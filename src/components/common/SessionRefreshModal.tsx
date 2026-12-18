import React, { useState, useEffect } from 'react';
import { AuthSession, AppLanguage } from '../../types';
import {
  loginAccount,
  getRegisteredUsers,
  getAuthSession,
  refreshServerTokenSafe,
  resolveApiUrl,
} from '../../services/storageService';
import { auth, signInWithGoogleFirebase } from '../../firebase';
import { Modal } from './Modal';
import { KeyRound, Eye, EyeOff, ShieldCheck, AlertCircle, LogOut } from 'lucide-react';

interface SessionRefreshModalProps {
  isOpen: boolean;
  authSession: AuthSession | null;
  language?: AppLanguage;
  onClose: () => void;
  onRefreshed: (session: AuthSession) => void;
  onLogout: () => void;
}

export const SessionRefreshModal: React.FC<SessionRefreshModalProps> = ({
  isOpen,
  authSession,
  language = 'fa',
  onClose,
  onRefreshed,
  onLogout,
}) => {
  const isEn = language === 'en';
  const [username, setUsername] = useState(
    authSession?.username || authSession?.identifier || ''
  );
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isGoogleAccount = Boolean(
    authSession &&
      (auth.currentUser ||
        (!getRegisteredUsers().some(
          (u) =>
            u.id === authSession.userId ||
            (authSession.username && u.username === authSession.username)
        ) &&
          authSession.userId.length >= 20 &&
          !authSession.userId.startsWith('usr_')))
  );

  useEffect(() => {
    if (!isOpen || !authSession) return;
    setUsername(authSession.username || authSession.identifier || '');
    setPassword('');
    setErrorMsg(null);

    let active = true;
    void refreshServerTokenSafe().then((tok) => {
      if (!active || !tok) return;
      const latest = getAuthSession();
      onRefreshed({
        ...(latest || authSession),
        token: tok,
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, authSession?.userId]);

  if (!isOpen || !authSession) return null;

  const handleRenew = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!username.trim() || password.trim().length < 4) {
      setErrorMsg(
        isEn
          ? 'Please enter your username and password (min 4 characters).'
          : 'لطفاً نام کاربری و رمز عبور خود (حداقل ۴ کاراکتر) را وارد کنید.'
      );
      return;
    }
    setIsSubmitting(true);
    try {
      const nextSession = await loginAccount({
        username: username.trim(),
        password: password.trim(),
      });
      if (!nextSession.token) {
        setErrorMsg(
          isEn
            ? 'Could not reach the server to mint an active session token. Please check your connection and try again.'
            : 'ارتباط با سرور برای دریافت توکن تایید‌شده برقرار نشد. لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.'
        );
        return;
      }
      onRefreshed(nextSession);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn
            ? 'Could not renew session. Please verify your password.'
            : 'تمدید نشست انجام نشد. لطفاً رمز عبور خود را بررسی کنید.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleRenew = async () => {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const user = await signInWithGoogleFirebase();
      let serverToken: string | undefined;
      let idToken = await user.getIdToken(false);
      if (idToken) {
        let tokenRes = await fetch(resolveApiUrl('/api/auth/google-session'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
        if (!tokenRes.ok) {
          idToken = await user.getIdToken(true);
          tokenRes = await fetch(resolveApiUrl('/api/auth/google-session'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
          });
        }
        if (tokenRes.ok) {
          const data = await tokenRes.json().catch(() => null);
          if (typeof data?.token === 'string') serverToken = data.token;
        }
      }
      if (!serverToken) {
        throw new Error(
          isEn
            ? 'Could not verify Google session on server.'
            : 'دریافت توکن تایید‌شده از سرور ناموفق بود.'
        );
      }
      const nextSession: AuthSession = {
        ...authSession,
        userId: user.uid,
        name: user.displayName || authSession.name,
        identifier: user.email || authSession.identifier,
        loggedInAt: new Date().toISOString(),
        token: serverToken,
      };
      localStorage.setItem('homeyar_auth_session', JSON.stringify(nextSession));
      onRefreshed(nextSession);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn
            ? 'Google verification failed or was cancelled.'
            : 'تایید نشست گوگل لغو یا با خطا مواجه شد.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEn ? 'Renew Active Session' : 'تایید و تمدید نشست کاربری'}
      description={
        isGoogleAccount
          ? isEn
            ? 'Re-verify your Google account once to continue syncing and managing family members.'
            : 'برای همگام‌سازی و مدیریت اعضای خانواده، نشست گوگل خود را مجدداً تایید کنید.'
          : isEn
            ? 'Your server session expired. Re-enter your password once without leaving the page.'
            : 'برای همگام‌سازی و ثبت یا دعوت اعضای خانواده روی سرور، رمز عبور خود را مجدداً تایید کنید.'
      }
      maxWidth="sm"
      zIndexClass="z-[60]"
    >
      <div className="space-y-4">
        {errorMsg && (
          <div className="p-3 rounded-xl hy-alert-danger text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {isGoogleAccount ? (
          <div className="space-y-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleGoogleRenew()}
              className="hy-btn-primary w-full py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? isEn
                    ? 'Verifying Google account...'
                    : 'در حال تایید حساب گوگل...'
                  : isEn
                    ? 'Verify with Google'
                    : 'تایید مجدد با حساب گوگل'}
              </span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleRenew} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                {isEn ? 'Username or Email' : 'نام کاربری یا ایمیل'}
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="hy-input w-full px-3.5 py-2 text-sm font-mono rounded-xl text-left"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                {isEn ? 'Password' : 'رمز عبور'}
              </label>
              <div className="relative">
                <KeyRound
                  className={`w-4 h-4 text-[var(--hy-text-muted)] absolute top-2.5 ${
                    isEn ? 'left-3' : 'right-3'
                  }`}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  dir="ltr"
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••"
                  className={`hy-input w-full py-2 text-sm rounded-xl text-left ${
                    isEn ? 'pl-9 pr-10' : 'pl-10 pr-9'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className={`absolute top-2.5 text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] cursor-pointer ${
                    isEn ? 'right-3' : 'left-3'
                  }`}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="hy-btn-primary w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {isSubmitting
                ? isEn
                  ? 'Verifying...'
                  : 'در حال تایید...'
                : isEn
                  ? 'Confirm & Continue'
                  : 'تایید رمز و ادامه'}
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleGoogleRenew()}
              className="hy-btn-soft w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isEn ? 'Verify with Google instead' : 'تایید مجدد با حساب گوگل'}</span>
            </button>
          </form>
        )}

        <div className="pt-2 border-t border-[var(--hy-border)] flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 text-[var(--hy-danger-text)] hover:underline font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isEn ? 'Full Sign Out' : 'خروج کامل از حساب'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] font-medium cursor-pointer"
          >
            {isEn ? 'Later' : 'بعداً'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
