import React, { useState, useEffect } from 'react';
import {
  AuthSession,
  AppLanguage,
  InviteToken,
  ThemeMode,
} from '../../types';
import {
  registerAccount,
  loginAccount,
  lookupInviteCode,
  getRegisteredUsers,
  requestPasswordReset,
  resetPasswordSelfService,
  containsNonEnglishCharacters,
  redeemInviteCode,
  setAppLanguage,
  getAppTheme,
  getAppThemeMode,
  setAppThemeMode,
  getCustomThemeOverrides,
  resolveApiUrl,
  STORAGE_KEYS,
} from '../../services/storageService';
import { auth, signInWithGoogleFirebase, signOutFirebase } from '../../firebase';
import { redeemInviteInFirestore } from '../../services/firebaseSyncService';
import { applyDocumentLanguage } from '../../utils/i18n';
import { applyPanelTheme, resolveIsDarkMode } from '../../utils/theme';
import warmHomeInteriorImg from '../../assets/images/warm_home_interior_1794737860806.jpg';
import homeyarLogo from '../../assets/images/homeyar_logo.png';
import {
  UserPlus,
  LogIn,
  KeyRound,
  User,
  AtSign,
  Link2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Sun,
  Moon,
  Mail,
} from 'lucide-react';

interface AuthGateProps {
  initialInviteCode?: string;
  initialLanguage?: AppLanguage;
  onAuthenticated: (session: AuthSession) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  initialInviteCode = '',
  initialLanguage = 'fa',
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'register' | 'login' | 'forgot'>(() =>
    getRegisteredUsers().length > 0 && !initialInviteCode ? 'login' : 'register'
  );
  const [language, setLanguage] = useState<AppLanguage>(
    initialLanguage === 'en' ? 'en' : 'fa'
  );
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getAppThemeMode());

  // Separate Display Full Name vs English-Only Login Username + Optional Contact
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [contact, setContact] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [inviteCode, setInviteCode] = useState(initialInviteCode.trim());
  const [showLoginInvite, setShowLoginInvite] = useState(Boolean(initialInviteCode.trim()));
  const [resolvedInvite, setResolvedInvite] = useState<InviteToken | null>(null);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // Forgot password states
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetDeliveryInfo, setResetDeliveryInfo] = useState<{
    channel: 'email' | 'sms';
    maskedDestination: string;
    expiresInMinutes: number;
  } | null>(null);
  const [verificationInput, setVerificationInput] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEn = language === 'en';
  const isDark = resolveIsDarkMode(themeMode);
  const trimmedUsername = username.trim();
  const usernameHasInvalidChars =
    mode === 'register'
      ? containsNonEnglishCharacters(trimmedUsername) || /\s/.test(trimmedUsername)
      : /[^\x00-\x7F۰-۹٠-٩]/.test(trimmedUsername) || /\s/.test(trimmedUsername);

  useEffect(() => {
    applyDocumentLanguage(language);
  }, [language]);

  useEffect(() => {
    let active = true;
    const trimmed = inviteCode.trim();
    if (!trimmed) {
      setResolvedInvite(null);
      return;
    }
    lookupInviteCode(trimmed)
      .then((inv) => {
        if (active) setResolvedInvite(inv);
      })
      .catch(() => {
        if (active) setResolvedInvite(null);
      });
    return () => {
      active = false;
    };
  }, [inviteCode]);

  const handleLanguageSelect = (lang: AppLanguage) => {
    setLanguage(lang);
    applyDocumentLanguage(lang);
  };

  const handleToggleDarkLight = () => {
    const nextMode: ThemeMode = isDark ? 'light' : 'dark';
    setThemeModeState(nextMode);
    setAppThemeMode(nextMode);
    applyPanelTheme(getAppTheme(), nextMode, getCustomThemeOverrides());
  };

  const switchMode = (next: 'register' | 'login' | 'forgot') => {
    setMode(next);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (next === 'forgot') {
      setResetStep('request');
      setResetDeliveryInfo(null);
      setVerificationInput('');
      setNewPassword('');
    }
  };

  const handleRequestResetOtp = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      const info = await requestPasswordReset(username);
      setResetDeliveryInfo({
        channel: info.deliveryChannel,
        maskedDestination: info.maskedDestination,
        expiresInMinutes: info.expiresInMinutes,
      });
      setResetStep('verify');
      setSuccessMsg(
        isEn
          ? `A 6-digit verification code has been sent to your email (${info.maskedDestination}). Valid for ${info.expiresInMinutes} minutes.`
          : `کد تایید ۶ رقمی به ایمیل ${info.maskedDestination} ارسال شد (اعتبار: ${info.expiresInMinutes} دقیقه).`
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn
            ? 'Could not send verification code. Please check your email details.'
            : 'ارسال کد بازیابی انجام نشد. لطفاً اطلاعات را بررسی کنید.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (usernameHasInvalidChars) {
      setErrorMsg(
        isEn
          ? 'Username must contain English letters/numbers only with no spaces (e.g. ali_rezaei).'
          : 'نام کاربری باید فقط با حروف و اعداد انگلیسی و بدون فاصله وارد شود (مثال: maryam.ahmadi).'
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const cleanUsernameInput = username.trim();
      if ((mode === 'register' || mode === 'login') && auth.currentUser) {
        await signOutFirebase().catch(() => {});
      }
      if (mode === 'register') {
        const { session } = await registerAccount({
          name,
          username: cleanUsernameInput,
          contact: contact.trim(),
          password,
          language,
          inviteCode: inviteCode.trim() || undefined,
        });
        onAuthenticated(session);
      } else if (mode === 'login') {
        const trimmedLoginInvite = inviteCode.trim();
        if (trimmedLoginInvite) {
          const validInv = await lookupInviteCode(trimmedLoginInvite);
          if (!validInv) {
            throw new Error(
              isEn
                ? 'The entered invite code is invalid or expired.'
                : 'کد دعوت وارد شده معتبر نیست یا یافت نشد.'
            );
          }
        }
        const session = await loginAccount({ username: cleanUsernameInput, password });
        if (trimmedLoginInvite) {
          await redeemInviteCode(trimmedLoginInvite, {
            name: session.name,
            identifier: session.identifier || session.username || '',
          });
        }
        onAuthenticated(session);
      } else if (mode === 'forgot') {
        if (resetStep === 'request') {
          const info = await requestPasswordReset(username);
          setResetDeliveryInfo({
            channel: info.deliveryChannel,
            maskedDestination: info.maskedDestination,
            expiresInMinutes: info.expiresInMinutes,
          });
          setResetStep('verify');
          setSuccessMsg(
            isEn
              ? `A 6-digit verification code has been sent to your email (${info.maskedDestination}). Valid for ${info.expiresInMinutes} minutes.`
              : `کد تایید ۶ رقمی به ایمیل ${info.maskedDestination} ارسال شد (اعتبار: ${info.expiresInMinutes} دقیقه).`
          );
        } else {
          await resetPasswordSelfService({
            identifier: username,
            verificationInput,
            newPassword,
          });
          setMode('login');
          setPassword('');
          setResetStep('request');
          setResetDeliveryInfo(null);
          setVerificationInput('');
          setNewPassword('');
          setSuccessMsg(
            isEn
              ? 'Password updated successfully! Sign in with your new password.'
              : 'رمز عبور با موفقیت تغییر یافت. اکنون با رمز جدید وارد شوید.'
          );
        }
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn
            ? 'Authentication error. Please check your details.'
            : 'خطا در ورود یا ثبت‌نام. لطفاً اطلاعات را بررسی کنید.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    try {
      try {
        localStorage.removeItem(STORAGE_KEYS.MANUAL_LOGOUT);
      } catch {
        // Ignore
      }
      const user = await signInWithGoogleFirebase();
      setAppLanguage(language);

      let serverToken: string | undefined;
      try {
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
            const tokenData = await tokenRes.json().catch(() => null);
            if (typeof tokenData?.token === 'string' && tokenData.token) {
              serverToken = tokenData.token;
            }
          }
        }
      } catch {
        // Offline / fallback
      }

      const trimmedCode = inviteCode.trim();
      if (trimmedCode) {
        const validInvite = await lookupInviteCode(trimmedCode);
        if (validInvite) {
          await redeemInviteInFirestore(validInvite.code).catch(() => false);
          await redeemInviteCode(validInvite.code, {
            name: user.displayName || user.email?.split('@')[0] || 'کاربر خانه‌یار',
            identifier: user.email || user.uid,
          }).catch(() => null);
        } else {
          await redeemInviteInFirestore(trimmedCode).catch(() => false);
        }
      }

      const session: AuthSession = {
        userId: user.uid,
        name: user.displayName || user.email?.split('@')[0] || (isEn ? 'HomeYar User' : 'کاربر خانه‌یار'),
        username: (user.email?.split('@')[0] || 'homeyar_user')
          .toLowerCase()
          .replace(/[^a-z0-9._-]/g, '_'),
        identifier: user.email || user.uid,
        language,
        loggedInAt: new Date().toISOString(),
        token: serverToken,
      };
      localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(session));
      onAuthenticated(session);
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn
            ? 'Google sign-in was cancelled or blocked.'
            : 'ورود با حساب گوگل لغو یا مسدود شد.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="min-h-dvh flex items-center justify-center p-4 sm:p-6 lg:p-10"
      style={{
        backgroundColor: 'var(--hy-bg)',
        backgroundImage: 'var(--hy-bg-accent)',
        color: 'var(--hy-text)',
      }}
    >
      <div className="hy-card w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl">
        {/* Architectural Showcase Panel — Intentional high-contrast dark surface with pure white text */}
        <div
          className="lg:col-span-5 relative p-7 sm:p-9 flex flex-col justify-between gap-8 overflow-hidden"
          style={{
            background: 'linear-gradient(155deg, var(--hy-hero-from), var(--hy-hero-to))',
            color: '#FFFFFF',
          }}
        >
          <img
            src={warmHomeInteriorImg}
            alt="HomeYar Living"
            className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/45 to-black/85" />

          <div className="relative z-10 space-y-6">
            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={homeyarLogo}
                  alt="HomeYar"
                  className="w-12 h-12 rounded-2xl object-cover shadow-md ring-2 ring-white/30 shrink-0"
                />
                <div className="min-w-0">
                  <h1 className="text-xl font-extrabold tracking-tight" style={{ color: '#FFFFFF' }}>
                    {isEn ? 'HomeYar' : 'خانه‌یار'}
                  </h1>
                  <p className="text-xs mt-0.5 truncate" style={{ color: 'rgba(255, 255, 255, 0.85)' }}>
                    {isEn ? 'Your Home, Organized.' : 'مدیریت یکپارچه خانه و خانواده'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Light / Dark Toggle on Entry Screen */}
                <button
                  type="button"
                  onClick={handleToggleDarkLight}
                  title={isEn ? (isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode') : (isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت شب')}
                  className="p-1.5 rounded-xl bg-black/35 hover:bg-black/50 border border-white/25 transition-colors cursor-pointer"
                  style={{ color: '#FFFFFF' }}
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>

                {/* Preferred Language Switcher */}
                <div
                  aria-label="Preferred Language"
                  className="flex items-center gap-1 p-1 rounded-xl bg-black/35 backdrop-blur-xs border border-white/25 text-[11px] font-semibold"
                >
                  <button
                    type="button"
                    onClick={() => handleLanguageSelect('fa')}
                    className="px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    style={
                      language === 'fa'
                        ? { backgroundColor: '#FFFFFF', color: '#141A29' }
                        : { color: 'rgba(255, 255, 255, 0.88)' }
                    }
                  >
                    فارسی
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageSelect('en')}
                    className="px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    style={
                      language === 'en'
                        ? { backgroundColor: '#FFFFFF', color: '#141A29' }
                        : { color: 'rgba(255, 255, 255, 0.88)' }
                    }
                  >
                    EN
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/20 space-y-4">
              <h2
                className="text-2xl sm:text-[26px] font-bold leading-snug text-balance"
                style={{ color: '#FFFFFF' }}
              >
                {isEn
                  ? 'Every room, bill, appliance & task — organized in one calm place.'
                  : 'آرامش و نظم در خانه؛ از لوازم و قبوض تا وظایف اعضای خانواده.'}
              </h2>

              <ul
                className="space-y-3 text-xs leading-relaxed pt-2"
                style={{ color: 'rgba(255, 255, 255, 0.90)' }}
              >
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#FBBF24]" />
                  <span>
                    {isEn
                      ? 'Invite family members via link or code, or start your own clean home'
                      : 'شروع یا پیوستن به خانه خانواده با کد دعوت'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#FBBF24]" />
                  <span>
                    {isEn
                      ? 'Multi-property & multi-warehouse tracking with expenses, warranties & bills'
                      : 'مدیریت چند ملک و چند انبار هم‌زمان با گارانتی، امور مالی، قبوض و لیست خرید'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#FBBF24]" />
                  <span>
                    {isEn
                      ? 'Offline-ready cache with instant password recovery & smart expense forecasts'
                      : 'پشتیبانی آفلاین، بازیابی سریع رمز عبور و پیش‌بینی هوشمند هزینه‌های ماه آینده'}
                  </span>
                </li>
              </ul>
            </div>
          </div>

          <div
            className="relative z-10 pt-5 border-t border-white/20 flex items-center justify-between text-[11px]"
            style={{ color: 'rgba(255, 255, 255, 0.78)' }}
          >
            <span>{isEn ? 'HomeYar Household Suite' : 'پلتفرم خانگی خانه‌یار'}</span>
            <span>{isEn ? 'Persian · English' : 'فارسی · انگلیسی'}</span>
          </div>
        </div>

        {/* Interactive Auth Form Panel — Strict semantic theme tokens */}
        <div
          className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center"
          style={{ backgroundColor: 'var(--hy-surface)', color: 'var(--hy-text)' }}
        >
          {/* Invite Banner if arriving via ?invite= */}
          {resolvedInvite && (
            <div className="mb-5 p-3.5 rounded-2xl hy-alert-success text-xs flex items-start gap-2.5">
              <Link2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  {isEn
                    ? `Invitation from ${resolvedInvite.createdByName}`
                    : `دعوت‌نامه اختصاصی از طرف: ${resolvedInvite.createdByName}`}
                </div>
                <div className="text-[11px] opacity-90 mt-0.5">
                  {isEn
                    ? `${resolvedInvite.invitedName ? `For: ${resolvedInvite.invitedName} · ` : ''}${resolvedInvite.relation} · Code: ${resolvedInvite.code}`
                    : `${resolvedInvite.invitedName ? `برای: ${resolvedInvite.invitedName} · ` : ''}نسبت: ${resolvedInvite.relation} · کد: ${resolvedInvite.code}`}
                </div>
              </div>
            </div>
          )}

          {/* Header & Segmented Tabs */}
          {mode !== 'forgot' ? (
            <div className="mb-6 space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-[var(--hy-text)]">
                  {mode === 'register'
                    ? isEn
                      ? 'Create your account'
                      : 'ساخت حساب کاربری جدید'
                    : isEn
                      ? 'Welcome back'
                      : 'ورود به حساب کاربری'}
                </h2>
                <p className="text-xs text-[var(--hy-text-muted)] mt-1 leading-relaxed">
                  {mode === 'register'
                    ? isEn
                      ? 'Enter your full name and choose an English username to start.'
                      : 'مشخصات خود را برای ساخت حساب کاربری و ورود به پنل خانه وارد کنید.'
                    : isEn
                      ? 'Sign in with your English username and password.'
                      : 'با نام کاربری انگلیسی و رمز عبور ثبت‌شده خود وارد پنل شوید.'}
                </p>
              </div>

              <div className="hy-segmented grid grid-cols-2 w-full text-xs font-bold">
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`hy-segmented-btn flex items-center justify-center gap-2 py-2 cursor-pointer whitespace-nowrap ${
                    mode === 'register' ? 'hy-segmented-btn-active text-[var(--hy-primary)]' : ''
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{isEn ? 'Register' : 'ثبت‌نام'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`hy-segmented-btn flex items-center justify-center gap-2 py-2 cursor-pointer whitespace-nowrap ${
                    mode === 'login' ? 'hy-segmented-btn-active text-[var(--hy-primary)]' : ''
                  }`}
                >
                  <LogIn className="w-4 h-4" />
                  <span>{isEn ? 'Sign In' : 'ورود'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mb-6 space-y-2">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer"
              >
                <ArrowRight className={`w-3.5 h-3.5 ${isEn ? 'rotate-180' : ''}`} />
                <span>{isEn ? 'Back to Sign In' : 'بازگشت به صفحه ورود'}</span>
              </button>
              <h2 className="text-xl font-extrabold text-[var(--hy-text)]">
                {isEn ? 'Reset forgotten password' : 'بازیابی و تغییر رمز عبور'}
              </h2>
              <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                {isEn
                  ? 'A one-time verification code will be sent exclusively to your registered email address (never displayed on screen).'
                  : 'کد تایید یک‌بارمصرف فقط به آدرس ایمیل ثبت‌شده شما ارسال می‌شود و برای امنیت بیشتر روی صفحه نمایش داده نمی‌شود.'}
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
                    {isEn ? 'Full Name' : 'نام و نام خانوادگی'}{' '}
                    <span className="text-[var(--hy-danger)]">*</span>
                  </label>
                  <div className="relative">
                    <User
                      className={`w-4 h-4 text-[var(--hy-text-muted)] absolute top-3 ${
                        isEn ? 'left-3' : 'right-3'
                      }`}
                    />
                    <input
                      type="text"
                      required
                      value={name}
                      onFocus={() => setFocusedField('name')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={
                        focusedField === 'name'
                          ? ''
                          : isEn
                            ? 'Maryam Ahmadi'
                            : 'مثال: مریم احمدی'
                      }
                      className={`hy-input w-full py-2.5 text-sm rounded-xl ${
                        isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
                    {isEn ? 'Email Address' : 'آدرس ایمیل'}{' '}
                    <span className="text-[var(--hy-danger)]">*</span>
                  </label>
                  <div className="relative">
                    <Mail
                      className={`w-4 h-4 text-[var(--hy-text-muted)] absolute top-3 ${
                        isEn ? 'left-3' : 'right-3'
                      }`}
                    />
                    <input
                      type="email"
                      required
                      dir="ltr"
                      value={contact}
                      onFocus={() => setFocusedField('contact')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder={
                        focusedField === 'contact' ? '' : 'name@gmail.com'
                      }
                      className={`hy-input w-full py-2.5 text-sm rounded-xl text-left ${
                        isEn ? 'pl-9 pr-3' : 'pl-3 pr-9'
                      }`}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--hy-text-muted)] mt-1">
                    {isEn
                      ? 'Required for admin verification (clearing data & password recovery).'
                      : 'الزامی برای مدیران — جهت ارسال کد تایید پاک‌سازی داده‌ها و بازیابی رمز عبور.'}
                  </p>
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-semibold text-[var(--hy-text)]">
                  {mode === 'forgot'
                    ? isEn
                      ? 'Username or Registered Email'
                      : 'نام کاربری یا ایمیل ثبت‌شده'
                    : isEn
                      ? 'Login Username (English letters only)'
                      : 'نام کاربری ورود (فقط حروف انگلیسی)'}{' '}
                  <span className="text-[var(--hy-danger)]">*</span>
                </label>
                {mode !== 'forgot' && (
                  <span className="text-[11px] text-[var(--hy-text-muted)]">
                    {isEn ? 'Distinct from full name' : 'متفاوت با نام و نام خانوادگی'}
                  </span>
                )}
              </div>
              <div className="relative">
                <AtSign
                  className={`w-4 h-4 text-[var(--hy-text-muted)] absolute top-3 ${
                    isEn ? 'left-3' : 'right-3'
                  }`}
                />
                <input
                  type="text"
                  required
                  dir="ltr"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={mode === 'forgot' && resetStep === 'verify'}
                  value={username}
                  onFocus={() => setFocusedField('username')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={
                    focusedField === 'username'
                      ? ''
                      : mode === 'forgot'
                        ? 'maryam.ahmadi / name@gmail.com'
                        : 'maryam.ahmadi'
                  }
                  className={`hy-input w-full py-2.5 text-sm font-mono rounded-xl text-left disabled:opacity-60 ${
                    usernameHasInvalidChars ? '!border-[var(--hy-danger)]' : ''
                  } ${isEn ? 'pl-9 pr-3.5' : 'pl-3.5 pr-9'}`}
                />
              </div>
              {usernameHasInvalidChars && (
                <p className="text-[11px] text-[var(--hy-danger)] mt-1 font-medium">
                  {isEn
                    ? 'Only English letters, digits, dot (.), underscore (_) or hyphen (-) are allowed — no spaces or Persian characters.'
                    : 'نام کاربری باید فقط با حروف انگلیسی و بدون فاصله وارد شود (حروف فارسی مجاز نیست).'}
                </p>
              )}
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[var(--hy-text)]">
                    {isEn ? 'Password' : 'رمز عبور'} <span className="text-[var(--hy-danger)]">*</span>
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-[11px] font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer"
                    >
                      {isEn ? 'Forgot password?' : 'فراموشی رمز عبور؟'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <KeyRound
                    className={`w-4 h-4 text-[var(--hy-text-muted)] absolute top-3 ${
                      isEn ? 'left-3' : 'right-3'
                    }`}
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    dir="ltr"
                    value={password}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      focusedField === 'password'
                        ? ''
                        : isEn
                          ? 'Min 4 chars'
                          : 'حداقل ۴ کاراکتر'
                    }
                    className={`hy-input w-full py-2.5 text-sm rounded-xl text-left ${
                      isEn ? 'pl-9 pr-10' : 'pl-10 pr-9'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className={`absolute top-2.5 text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] cursor-pointer ${
                      isEn ? 'right-3' : 'left-3'
                    }`}
                    title={showPassword ? 'مخفی کردن رمز' : 'نمایش رمز'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'forgot' && resetStep === 'verify' && (
              <div className="space-y-4 p-4 rounded-2xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                {resetDeliveryInfo && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--hy-text-muted)] pb-2 border-b border-[var(--hy-border)]">
                    <div className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[var(--hy-primary)] shrink-0" />
                      <span>
                        {isEn
                          ? `Sent to email: ${resetDeliveryInfo.maskedDestination}`
                          : `ارسال‌شده به ایمیل: ${resetDeliveryInfo.maskedDestination}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setResetStep('request');
                        setVerificationInput('');
                        setErrorMsg(null);
                        setSuccessMsg(null);
                      }}
                      className="text-[var(--hy-primary)] font-semibold hover:underline cursor-pointer shrink-0"
                    >
                      {isEn ? 'Change' : 'تغییر حساب'}
                    </button>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-[var(--hy-text)]">
                      {isEn ? '6-Digit Verification Code' : 'کد تایید ۶ رقمی'}{' '}
                      <span className="text-[var(--hy-danger)]">*</span>
                    </label>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleRequestResetOtp()}
                      className="text-[11px] font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      {isEn ? 'Resend code' : 'ارسال مجدد کد'}
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    dir="ltr"
                    value={verificationInput}
                    onFocus={() => setFocusedField('verify')}
                    onBlur={() => setFocusedField(null)}
                    onChange={(e) => setVerificationInput(e.target.value)}
                    placeholder={
                      focusedField === 'verify' ? '' : '123456'
                    }
                    className="hy-input w-full px-3.5 py-2 text-sm font-mono tracking-widest text-center rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
                    {isEn ? 'New Password' : 'رمز عبور جدید'}{' '}
                    <span className="text-[var(--hy-danger)]">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={4}
                      dir="ltr"
                      value={newPassword}
                      onFocus={() => setFocusedField('newPassword')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={
                        focusedField === 'newPassword'
                          ? ''
                          : isEn
                            ? 'Min 4 chars'
                            : 'حداقل ۴ کاراکتر'
                      }
                      className={`hy-input w-full py-2 text-sm rounded-xl text-left ${
                        isEn ? 'pl-3.5 pr-10' : 'pl-10 pr-3.5'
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
              </div>
            )}

            {(mode === 'register' || (mode === 'login' && showLoginInvite)) && (
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-semibold text-[var(--hy-text)]">
                    {isEn ? 'Home Invite Code or Link (Optional)' : 'کد یا لینک دعوت عضویت در خانه (اختیاری)'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowLoginInvite(false);
                        setInviteCode('');
                      }}
                      className="text-[11px] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] cursor-pointer"
                    >
                      {isEn ? 'Hide' : 'بستن'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Link2
                    className={`w-4 h-4 text-[var(--hy-text-muted)] absolute top-3 ${
                      isEn ? 'left-3' : 'right-3'
                    }`}
                  />
                  <input
                    type="text"
                    dir="ltr"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={inviteCode}
                    onFocus={() => setFocusedField('invite')}
                    onBlur={() => setFocusedField(null)}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder={
                      focusedField === 'invite' ? '' : 'aK9#mP2@xQ7!vL4$'
                    }
                    className={`hy-input w-full py-2.5 text-sm font-mono rounded-xl text-left ${
                      isEn ? 'pl-9 pr-3.5' : 'pl-3.5 pr-9'
                    }`}
                  />
                </div>
              </div>
            )}

            {mode === 'login' && !showLoginInvite && (
              <button
                type="button"
                onClick={() => setShowLoginInvite(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>
                  {isEn
                    ? 'Joining a new home with an invite code?'
                    : 'کد دعوت عضویت در خانه جدید دارید؟'}
                </span>
              </button>
            )}

            {successMsg && (
              <div className="p-3 rounded-xl hy-alert-success text-xs flex items-start gap-2 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl hy-alert-danger text-xs flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="hy-btn-primary w-full py-3 rounded-xl disabled:opacity-60 text-sm font-bold shadow-xs cursor-pointer"
            >
              {isSubmitting
                ? isEn
                  ? 'Please wait...'
                  : 'در حال پردازش...'
                : mode === 'register'
                  ? isEn
                    ? 'Register & Enter HomeYar'
                    : 'تکمیل ثبت‌نام و ورود به خانه‌یار'
                  : mode === 'login'
                    ? isEn
                      ? 'Sign In'
                      : 'ورود به پنل خانه'
                    : resetStep === 'request'
                      ? isEn
                        ? 'Send Recovery Code'
                        : 'دریافت کد بازیابی رمز عبور'
                      : isEn
                        ? 'Save New Password'
                        : 'ثبت رمز عبور جدید'}
            </button>

            {mode !== 'forgot' && (
              <div className="pt-2 space-y-2.5">
                <div className="flex items-center gap-3 text-[11px] text-[var(--hy-text-muted)]">
                  <div className="h-px bg-[var(--hy-border)] flex-1" />
                  <span>{isEn ? 'OR SYNC ACROSS WEB & ANDROID' : 'یا همگام‌سازی ابری وب و اندروید'}</span>
                  <div className="h-px bg-[var(--hy-border)] flex-1" />
                </div>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full py-2.5 px-4 rounded-xl border border-[var(--hy-border-strong)] bg-[var(--hy-surface-elevated)] hover:bg-[var(--hy-surface-muted)] text-[var(--hy-text)] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4 text-[var(--hy-success)]" />
                  <span>
                    {isEn
                      ? 'Continue with Google (Shared Cloud Database)'
                      : 'ورود و همگام‌سازی با گوگل (دیتابیس مشترک وب و اندروید)'}
                  </span>
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
