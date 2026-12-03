import React, { useState, useEffect } from 'react';
import { AppLanguage } from '../../types';
import {
  requestDataWipeVerificationCode,
  verifyDataWipeCode,
} from '../../services/storageService';
import { toPersianDigits } from '../../utils/formatters';
import { Modal } from './Modal';
import {
  ShieldAlert,
  Mail,
  Send,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  Trash2,
  Users,
} from 'lucide-react';

interface DataWipeVerifyModalProps {
  isOpen: boolean;
  language: AppLanguage;
  adminEmail: string;
  adminName: string;
  onClose: () => void;
  onConfirmedWipe: () => void;
  onGoToFamily: () => void;
}

export const DataWipeVerifyModal: React.FC<DataWipeVerifyModalProps> = ({
  isOpen,
  language,
  adminEmail,
  adminName,
  onClose,
  onConfirmedWipe,
  onGoToFamily,
}) => {
  const isEn = language === 'en';
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [codeInput, setCodeInput] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [expiresInMinutes, setExpiresInMinutes] = useState(10);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setStep('request');
      setCodeInput('');
      setMaskedEmail('');
      setErrorMsg(null);
      setInfoMsg(null);
      setCooldownSec(0);
      setIsLoading(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  if (!isOpen) return null;

  const handleSendCode = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setIsLoading(true);
    try {
      const res = await requestDataWipeVerificationCode({
        email: adminEmail,
        userName: adminName,
        language,
      });
      setMaskedEmail(res.maskedDestination);
      setExpiresInMinutes(res.expiresInMinutes);
      setStep('verify');
      setCooldownSec(45);
      setInfoMsg(
        isEn
          ? `A 6-digit verification code has been sent to ${res.maskedDestination}. Check your inbox (and spam folder).`
          : `کد تایید ۶ رقمی به ایمیل ${res.maskedDestination} ارسال شد (اعتبار: ${toPersianDigits(res.expiresInMinutes)} دقیقه). لطفاً صندوق ورودی یا اسپم را بررسی کنید.`
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not send verification email.'
            : 'خطا در ارسال کد تایید به ایمیل.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyAndWipe = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const verified = await verifyDataWipeCode({
        email: adminEmail,
        code: codeInput,
      });
      if (verified) {
        onConfirmedWipe();
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Invalid or expired verification code.'
            : 'کد تایید وارد شده نادرست یا منقضی شده است.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isEn
          ? 'Verify Email Before Clearing All Data'
          : 'تایید ایمیل برای پاک‌سازی کامل داده‌ها'
      }
      description={
        isEn
          ? 'An email verification code is mandatory before wiping all app data.'
          : 'برای امنیت اطلاعات، پاک‌سازی کامل داده‌ها فقط با دریافت و ثبت کد تایید ارسالی به ایمیل مدیر امکان‌پذیر است.'
      }
      maxWidth="sm"
    >
      <div className="space-y-4">
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5 leading-relaxed">
          <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">
              {isEn ? 'Permanent Data Reset Warning' : 'هشدار حذف کامل تمامی اطلاعات'}
            </div>
            <p className="mt-1 text-[11px] text-rose-800">
              {isEn
                ? 'All assets, financial transactions, installments, vehicles, tasks, shopping lists, inventory, bills, and reminders will be permanently erased.'
                : 'تمام اموال، تراکنش‌ها، اقساط، خودروها، وظایف، لیست خرید، انبارک‌ها، قبوض و یادآورها به‌طور کامل حذف و یک پنل خام ساخته می‌شود.'}
            </p>
          </div>
        </div>

        {!adminEmail ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border-strong)] text-[var(--hy-text)] text-xs flex items-start gap-2.5 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-[var(--hy-secondary)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold">
                  {isEn
                    ? 'Admin email address is not registered'
                    : 'ایمیل مدیر یا مالک خانه هنوز ثبت نشده است'}
                </div>
                <p className="text-[11px] text-[var(--hy-text-muted)]">
                  {isEn
                    ? 'To clear all data, a valid email address must first be registered for the admin/owner in Family Members & Permissions.'
                    : 'برای پاک‌سازی تمام دیتاها باید کد تایید به ایمیل مدیر ارسال شود. لطفاً ابتدا در بخش «اعضای خانواده و دسترسی‌ها» ایمیل معتبری برای مدیر ثبت کنید.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] rounded-lg cursor-pointer"
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToFamily();
                }}
                className="hy-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  {isEn ? 'Register Admin Email' : 'ثبت ایمیل در اعضای خانواده'}
                </span>
              </button>
            </div>
          </div>
        ) : step === 'request' ? (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[var(--hy-text-muted)]">
                <Mail className="w-4 h-4 text-[var(--hy-primary)] shrink-0" />
                <span>{isEn ? 'Admin email:' : 'ایمیل ثبت‌شده مدیر:'}</span>
              </div>
              <span className="font-mono font-bold text-[var(--hy-text)] text-xs" dir="ltr">
                {adminEmail}
              </span>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={onClose}
                disabled={isLoading}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] rounded-lg cursor-pointer"
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                type="button"
                onClick={() => void handleSendCode()}
                disabled={isLoading}
                className="hy-btn-danger inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer disabled:opacity-60 shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {isLoading
                    ? isEn
                      ? 'Sending code...'
                      : 'در حال ارسال کد...'
                    : isEn
                      ? 'Send Verification Code to Email'
                      : 'ارسال کد تایید به ایمیل'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleVerifyAndWipe} className="space-y-4">
            {infoMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--hy-text)]">
                  {isEn ? '6-Digit Email Verification Code' : 'کد تایید ۶ رقمی ارسال‌شده'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  disabled={isLoading || cooldownSec > 0}
                  onClick={() => void handleSendCode()}
                  className="text-[11px] font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {cooldownSec > 0
                    ? isEn
                      ? `Resend (${cooldownSec}s)`
                      : `ارسال مجدد (${toPersianDigits(cooldownSec)} ثانیه)`
                    : isEn
                      ? 'Resend code'
                      : 'ارسال مجدد کد'}
                </button>
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[var(--hy-text-subtle)] absolute right-3 top-3" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  dir="ltr"
                  autoFocus
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="123456"
                  className="hy-input w-full px-10 py-2.5 text-sm font-mono tracking-[0.35em] text-center rounded-xl"
                />
              </div>
              {maskedEmail && (
                <p className="text-[11px] text-[var(--hy-text-muted)]">
                  {isEn
                    ? `Sent strictly to ${maskedEmail} (expires in ${expiresInMinutes} min).`
                    : `کد فقط به ایمیل ${maskedEmail} ارسال شده است و روی صفحه نمایش داده نمی‌شود.`}
                </p>
              )}
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={onClose}
                disabled={isLoading}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] rounded-lg cursor-pointer"
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                type="submit"
                disabled={isLoading || codeInput.trim().length < 6}
                className="hy-btn-danger inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg cursor-pointer disabled:opacity-50 shadow-xs"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {isLoading
                    ? isEn
                      ? 'Verifying...'
                      : 'در حال بررسی...'
                    : isEn
                      ? 'Verify Code & Clear All Data'
                      : 'تایید کد و پاک کردن تمام دیتاها'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
};
