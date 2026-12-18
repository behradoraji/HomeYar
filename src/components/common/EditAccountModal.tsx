import React, { useState, useEffect, useRef } from 'react';
import { AuthSession, FamilyMember, AppLanguage } from '../../types';
import {
  getCurrentUserAccountContact,
  updateCurrentAccountProfile,
} from '../../services/storageService';
import { Modal } from './Modal';
import {
  UserCog,
  Mail,
  Phone,
  User,
  Lock,
  Upload,
  Check,
  AlertCircle,
  KeyRound,
  RotateCcw,
} from 'lucide-react';

interface EditAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  authSession?: AuthSession | null;
  activeMember?: FamilyMember | null;
  language?: AppLanguage;
  onUpdated: (session: AuthSession) => void;
}

const AVATAR_EMOJIS = ['👩🏻', '👨🏻', '🧑🏻', '👧🏻', '👦🏻', '👵🏻', '👴🏻', '🧕🏻', '🧔🏻', '🏡'];

const compressAvatarImage = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Invalid image file'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(64, Math.round((img.width || maxSide) * scale));
        const targetH = Math.max(64, Math.round((img.height || maxSide) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
};

export const EditAccountModal: React.FC<EditAccountModalProps> = ({
  isOpen,
  onClose,
  authSession,
  activeMember,
  language = 'fa',
  onUpdated,
}) => {
  const isEn = language === 'en';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [avatar, setAvatar] = useState('👤');
  const [isLocalAccount, setIsLocalAccount] = useState(true);
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const contact = getCurrentUserAccountContact();
    setName(authSession?.name || activeMember?.name || '');
    setEmail(contact.email || activeMember?.email || '');
    setPhone(contact.phone || activeMember?.phone || '');
    setAvatar(activeMember?.avatar || '👤');
    setIsLocalAccount(contact.isLocalAccount || !authSession?.userId?.startsWith('firebase'));
    setShowPasswordSection(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setErrorMsg(null);
    setIsSaving(false);
  }, [isOpen, authSession, activeMember]);

  const isImageAvatar =
    avatar.startsWith('data:') || avatar.startsWith('http') || avatar.startsWith('/');

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressAvatarImage(file);
      setAvatar(compressed);
    } catch {
      setErrorMsg(
        isEn ? 'Failed to process selected photo.' : 'خطا در پردازش تصویر انتخاب‌شده.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim()) {
      setErrorMsg(isEn ? 'Display name is required.' : 'لطفاً نام نمایشی خود را وارد کنید.');
      return;
    }

    if (showPasswordSection && newPassword.trim()) {
      if (newPassword.trim().length < 4) {
        setErrorMsg(
          isEn
            ? 'New password must be at least 4 characters.'
            : 'رمز عبور جدید باید حداقل ۴ کاراکتر باشد.'
        );
        return;
      }
      if (newPassword.trim() !== confirmPassword.trim()) {
        setErrorMsg(
          isEn
            ? 'New password and confirmation do not match.'
            : 'رمز عبور جدید با تکرار آن مطابقت ندارد.'
        );
        return;
      }
      if (!currentPassword.trim()) {
        setErrorMsg(
          isEn
            ? 'Please enter your current password to set a new one.'
            : 'برای تغییر رمز عبور، وارد کردن رمز عبور فعلی الزامی است.'
        );
        return;
      }
    }

    setIsSaving(true);
    try {
      const updated = await updateCurrentAccountProfile({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        avatar,
        currentPassword: showPasswordSection && newPassword.trim() ? currentPassword.trim() : undefined,
        newPassword: showPasswordSection && newPassword.trim() ? newPassword.trim() : undefined,
      });
      onUpdated(updated);
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isEn ? 'Could not save account changes.' : 'ذخیره تغییرات حساب کاربری ناموفق بود.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEn ? 'Edit User Account' : 'ویرایش حساب کاربری'}
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Avatar & Username Header */}
        <div className="p-3.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {isImageAvatar ? (
                <img
                  src={avatar}
                  alt={name || 'کاربر'}
                  className="w-14 h-14 rounded-full object-cover border-2 border-[var(--hy-primary)] shrink-0 shadow-xs"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-[var(--hy-primary-soft)] border-2 border-[var(--hy-primary-soft-border)] flex items-center justify-center text-2xl shrink-0">
                  {avatar}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <UserCog className="w-3.5 h-3.5 text-[var(--hy-primary)] shrink-0" />
                  <span className="text-xs font-bold text-[var(--hy-text)] truncate">
                    {name || authSession?.name || (isEn ? 'HomeYar User' : 'کاربر خانه‌یار')}
                  </span>
                </div>
                <div
                  className="text-[11px] font-mono text-[var(--hy-text-muted)] mt-0.5 truncate"
                  dir="ltr"
                >
                  @{authSession?.username || authSession?.identifier || 'user'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadAvatar}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="hy-btn-soft inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isEn ? 'Photo' : 'آپلود عکس'}</span>
              </button>
              {isImageAvatar && (
                <button
                  type="button"
                  onClick={() => setAvatar('👤')}
                  title={isEn ? 'Reset to emoji' : 'بازگشت به آواتار'}
                  className="p-1.5 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--hy-border)]">
            {AVATAR_EMOJIS.map((em) => {
              const selected = avatar === em;
              return (
                <button
                  key={em}
                  type="button"
                  onClick={() => setAvatar(em)}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center text-base transition-all cursor-pointer ${
                    selected
                      ? 'bg-[var(--hy-primary-soft)] ring-2 ring-[var(--hy-primary)] scale-105'
                      : 'bg-[var(--hy-surface)] border border-[var(--hy-border)] hover:border-[var(--hy-primary)]'
                  }`}
                >
                  {em}
                </button>
              );
            })}
          </div>
        </div>

        {/* Display Name */}
        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[var(--hy-text)]">
            {isEn ? 'Full / Display Name' : 'نام و نام خانوادگی (نام نمایشی)'}{' '}
            <span className="text-[var(--hy-danger)]">*</span>
          </label>
          <div className="relative">
            <User
              className={`w-4 h-4 text-[var(--hy-text-subtle)] absolute top-2.5 ${
                isEn ? 'left-3' : 'right-3'
              }`}
            />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isEn ? 'e.g. Sara Mohammadi' : 'مثلاً: سارا محمدی'}
              className={`hy-input w-full py-2 text-xs rounded-xl ${
                isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
              }`}
            />
          </div>
        </div>

        {/* Email & Phone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--hy-text)]">
              {isEn ? 'Email Address' : 'ایمیل (جهت بازیابی و تایید امنیتی)'}
            </label>
            <div className="relative">
              <Mail
                className={`w-4 h-4 text-[var(--hy-text-subtle)] absolute top-2.5 ${
                  isEn ? 'left-3' : 'right-3'
                }`}
              />
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className={`hy-input w-full py-2 text-xs rounded-xl text-left ${
                  isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
                }`}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[var(--hy-text)]">
              {isEn ? 'Phone Number' : 'شماره تماس'}
            </label>
            <div className="relative">
              <Phone
                className={`w-4 h-4 text-[var(--hy-text-subtle)] absolute top-2.5 ${
                  isEn ? 'left-3' : 'right-3'
                }`}
              />
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09123456789"
                className={`hy-input w-full py-2 text-xs rounded-xl text-left ${
                  isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'
                }`}
              />
            </div>
          </div>
        </div>

        {/* Optional Password Change (for non-Google / local accounts) */}
        {isLocalAccount && (
          <div className="rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--hy-text)]">
                <KeyRound className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                <span>{isEn ? 'Change Password (Optional)' : 'تغییر رمز عبور (اختیاری)'}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPasswordSection((v) => !v);
                  setCurrentPassword('');
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                className="text-[11px] font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer"
              >
                {showPasswordSection
                  ? isEn
                    ? 'Hide'
                    : 'انصراف از تغییر رمز'
                  : isEn
                    ? 'Change Password'
                    : 'تغییر رمز عبور'}
              </button>
            </div>

            {showPasswordSection && (
              <div className="space-y-2.5 pt-1">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-[var(--hy-text-muted)]">
                    {isEn ? 'Current Password' : 'رمز عبور فعلی'}
                  </label>
                  <div className="relative">
                    <Lock
                      className={`w-3.5 h-3.5 text-[var(--hy-text-subtle)] absolute top-2.5 ${
                        isEn ? 'left-3' : 'right-3'
                      }`}
                    />
                    <input
                      type="password"
                      dir="ltr"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••"
                      className={`hy-input w-full py-1.5 text-xs rounded-lg ${
                        isEn ? 'pl-8 pr-3' : 'pr-8 pl-3'
                      }`}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--hy-text-muted)]">
                      {isEn ? 'New Password' : 'رمز عبور جدید (حداقل ۴ کاراکتر)'}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••"
                      className="hy-input w-full px-3 py-1.5 text-xs rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[var(--hy-text-muted)]">
                      {isEn ? 'Confirm New Password' : 'تکرار رمز عبور جدید'}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••"
                      className="hy-input w-full px-3 py-1.5 text-xs rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl hy-alert-danger text-xs flex items-start gap-2 leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--hy-border)]">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] rounded-lg cursor-pointer"
          >
            {isEn ? 'Cancel' : 'انصراف'}
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="hy-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer disabled:opacity-60 shadow-xs"
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {isSaving
                ? isEn
                  ? 'Saving...'
                  : 'در حال ذخیره...'
                : isEn
                  ? 'Save Changes'
                  : 'ذخیره اطلاعات حساب'}
            </span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
