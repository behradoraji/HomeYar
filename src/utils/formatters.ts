/**
 * Language-aware number, date digit, and currency formatting utilities
 */
import type { AppLanguage } from '../types';

export const getActiveFormattingLanguage = (): AppLanguage => {
  if (typeof document !== 'undefined' && document.documentElement.lang === 'en') {
    return 'en';
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('homeyar_language');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed === 'en' || parsed === 'fa') return parsed;
      }
    }
  } catch {
    // Fallback to document/default
  }
  return 'fa';
};

export const toEnglishDigits = (str: string | number): string => {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
};

// Convert digits based on active language: Persian digits (۰-۹) in 'fa', English digits (0-9) in 'en'
export const toPersianDigits = (str: string | number, forceLanguage?: AppLanguage): string => {
  if (str === null || str === undefined) return '';
  const lang = forceLanguage || getActiveFormattingLanguage();
  if (lang === 'en') {
    return toEnglishDigits(str);
  }
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return toEnglishDigits(str).replace(/[0-9]/g, (w) => persianDigits[+w]);
};

export const formatLocalizedDigits = toPersianDigits;

// Format currency in Iranian Toman with thousand separators respecting app language
export const formatCurrency = (amount: number, forceLanguage?: AppLanguage | boolean): string => {
  const lang: AppLanguage =
    typeof forceLanguage === 'string' ? forceLanguage : getActiveFormattingLanguage();
  if (isNaN(amount)) {
    return lang === 'en' ? '0 Toman' : '۰ تومان';
  }
  if (lang === 'en') {
    const formatted = new Intl.NumberFormat('en-US').format(amount);
    return `${formatted} Toman`;
  }
  const formatted = new Intl.NumberFormat('fa-IR').format(amount);
  return `${formatted} تومان`;
};

// Format simple number with thousand separators respecting app language
export const formatNumber = (num: number, forceLanguage?: AppLanguage): string => {
  const lang = forceLanguage || getActiveFormattingLanguage();
  if (isNaN(num)) return lang === 'en' ? '0' : '۰';
  return new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'fa-IR').format(num);
};

// Format date string digits to match active language
export const formatLocalizedDateStr = (dateStr: string, forceLanguage?: AppLanguage): string => {
  return toPersianDigits(dateStr, forceLanguage);
};

// Relative days label respecting app language
export const getDaysRemainingLabel = (
  targetDateStr: string,
  forceLanguage?: AppLanguage
): { label: string; isPast: boolean; days: number } => {
  const lang = forceLanguage || getActiveFormattingLanguage();
  const now = new Date();
  const target = new Date(toEnglishDigits(targetDateStr).replace(/\//g, '-'));

  if (isNaN(target.getTime())) {
    return { label: toPersianDigits(targetDateStr, lang), isPast: false, days: 0 };
  }

  const diffTime = target.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (lang === 'en') {
    if (diffDays === 0) return { label: 'Today', isPast: false, days: 0 };
    if (diffDays === 1) return { label: 'Tomorrow', isPast: false, days: 1 };
    if (diffDays === -1) return { label: 'Yesterday', isPast: true, days: -1 };
    if (diffDays > 1) return { label: `${diffDays} days left`, isPast: false, days: diffDays };
    return { label: `${Math.abs(diffDays)} days ago`, isPast: true, days: diffDays };
  }

  if (diffDays === 0) {
    return { label: 'امروز', isPast: false, days: 0 };
  } else if (diffDays === 1) {
    return { label: 'فردا', isPast: false, days: 1 };
  } else if (diffDays === -1) {
    return { label: 'دیروز', isPast: true, days: -1 };
  } else if (diffDays > 1) {
    return { label: `${toPersianDigits(diffDays, 'fa')} روز مانده`, isPast: false, days: diffDays };
  } else {
    return {
      label: `${toPersianDigits(Math.abs(diffDays), 'fa')} روز گذشته`,
      isPast: true,
      days: diffDays,
    };
  }
};
