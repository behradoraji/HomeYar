import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AppLanguage,
  NavigationModule,
} from '../../types';
import { toPersianDigits } from '../../utils/formatters';
import {
  LayoutDashboard,
  CheckSquare,
  Bell,
  Receipt,
  Zap,
  Tv2,
  Wrench,
  FileText,
  Users,
  Sparkles,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Check,
  ScanBarcode,
  Camera,
  KeyRound,
  FileSpreadsheet,
  Wallet,
  TrendingUp,
} from 'lucide-react';

export interface OnboardingSectionStep {
  id: string;
  targetModule: NavigationModule;
  titleFa: string;
  titleEn: string;
  subtitleFa: string;
  subtitleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  highlightsFa: string[];
  highlightsEn: string[];
  icon: React.ComponentType<{ className?: string }>;
}

export const ONBOARDING_SECTIONS: OnboardingSectionStep[] = [
  {
    id: 'dashboard',
    targetModule: 'dashboard',
    titleFa: 'داشبورد یکپارچه و پیش‌بینی بودجه',
    titleEn: 'Home Dashboard & Budget Forecast',
    subtitleFa: 'نمای لحظه‌ای خانه، تنخواه و میانگین متحرک مخارج',
    subtitleEn: 'Live home pulse, petty cash & moving-average forecast',
    descriptionFa:
      'همه شاخص‌های حیاتی خانه از جمله کارهای امروز، قبوض پیش‌رو، باقی‌مانده تنخواه و نمودار پیش‌بینی مخارج ماه آینده در یک نگاه پیش روی شماست.',
    descriptionEn:
      'See today’s tasks, upcoming bills, remaining petty cash, and next-month expense forecasts with smart budget recommendations in one place.',
    highlightsFa: [
      'نمایش مخارج ماه جاری در کنار باقی‌مانده تنخواه خانه',
      'نمودار پیش‌بینی مخارج ماه آینده با پیشنهاد خودکار بودجه',
      'دسترسی سریع به ثبت هزینه، تعمیر، خرید یا افزودن وسیله',
    ],
    highlightsEn: [
      'Monthly expenses paired with remaining household petty cash',
      'Next-month moving-average forecast with one-click budget apply',
      'Quick navigation shortcuts to every household workflow',
    ],
    icon: LayoutDashboard,
  },
  {
    id: 'tasks',
    targetModule: 'tasks',
    titleFa: 'وظایف، لیست خرید و انبارک یکپارچه',
    titleEn: 'Unified Tasks, Shopping & Pantry',
    subtitleFa: 'چرخه کامل از برنامه‌ریزی تا خرید و موجودی انبارک',
    subtitleEn: 'From daily chores and receipt scan to pantry stock',
    descriptionFa:
      'کارهای خانه، لیست‌های خرید اعضا، اسکن خودکار فاکتور فروشگاه و موجودی انبارک‌ها به‌صورت کاملاً متصل با یکدیگر کار می‌کنند.',
    descriptionEn:
      'Household tasks, shared shopping lists, store receipt scanning, and multi-warehouse inventory stay seamlessly connected.',
    highlightsFa: [
      'اسکن تصویر یا عکس فاکتور و ثبت ردیف‌های کالا با واحد و تعداد',
      'افزودن خودکار اقلام خریداری‌شده به موجودی انبارک و مخارج مالی',
      'ارسال نوتیفیکیشن صوتی هنگام تخصیص وظیفه یا لیست خرید به اعضا',
    ],
    highlightsEn: [
      'Scan store receipts via camera or upload and add items in batch',
      'Automatically sync purchased items into pantry stock & finances',
      'Assign tasks to members with instant alert notifications',
    ],
    icon: CheckSquare,
  },
  {
    id: 'reminders',
    targetModule: 'reminders',
    titleFa: 'یادآوری‌ها و تقویم سررسیدها',
    titleEn: 'Reminders & Due-Date Timeline',
    subtitleFa: 'پیگیری هوشمند قبوض، سرویس‌ها و تعهدات',
    subtitleEn: 'Never miss a bill, chore, or periodic checkup',
    descriptionFa:
      'تمام سررسیدهای نزدیک از قبیل مهلت پرداخت قبوض، کارهای عقب‌افتاده، سرویس‌های دوره‌ای و یادداشت‌های شخصی در این بخش جمع‌آوری می‌شوند.',
    descriptionEn:
      'Track upcoming utility deadlines, overdue tasks, maintenance intervals, and custom family reminders in one chronological stream.',
    highlightsFa: [
      'دسته‌بندی خودکار موارد فوری، امروز و روزهای آینده',
      'امکان ارسال پیام پیگیری مستقیم برای عضو مسئول هر مورد',
      'ساخت یادآور سفارشی برای رویدادها و کارهای تکرارشونده',
    ],
    highlightsEn: [
      'Automatic priority grouping for urgent and upcoming deadlines',
      'Send direct follow-up alerts to assigned family members',
      'Create custom personal or shared household reminders',
    ],
    icon: Bell,
  },
  {
    id: 'finance',
    targetModule: 'finance',
    titleFa: 'امور مالی، تنخواه و کارت‌های بانکی',
    titleEn: 'Finances, Petty Cash & Bank Cards',
    subtitleFa: 'کنترل مخارج، بودجه‌بندی و گزارش ماهانه',
    subtitleEn: 'Expense ledger, monthly budgets & visual trends',
    descriptionFa:
      'هزینه‌ها، درآمدها، واریز به تنخواه و برداشت از آن را ثبت کنید و روند تغییرات ماهانه را با نمودارهای دقیق بررسی نمایید.',
    descriptionEn:
      'Record expenses, income, petty cash deposits, and card balances while tracking category breakdowns month over month.',
    highlightsFa: [
      'اتصال خودکار خریدهای ثبت‌شده از لیست خرید به مخارج خانه',
      'انتخاب خودکار دسته‌بندی هنگام انتخاب «واریز به تنخواه»',
      'نمودارهای میله‌ای ظریف و مقایسه ماه‌به‌ماه مخارج',
    ],
    highlightsEn: [
      'Purchases from shopping lists automatically log into house expenses',
      'Smart auto-categorization for petty cash deposits',
      'Compact month-by-month comparison bar charts',
    ],
    icon: Receipt,
  },
  {
    id: 'services',
    targetModule: 'services',
    titleFa: 'قبوض و خدمات شهری خانه',
    titleEn: 'Utility Bills & Services',
    subtitleFa: 'اسکن بارکد قبض و ثبت وضعیت پرداخت',
    subtitleEn: 'Barcode bill scanning & payment tracking',
    descriptionFa:
      'قبوض آب، برق، گاز، تلفن و شارژ ساختمان را ثبت کنید یا با اسکن بارکد قبض، مبلغ و مهلت پرداخت را به‌صورت خودکار بخوانید.',
    descriptionEn:
      'Manage water, electricity, gas, internet, and building charges with barcode scanning to extract bill amounts and due dates.',
    highlightsFa: [
      'اسکن بارکد قبض با دوربین یا تصویر برای استخراج خودکار مبلغ و مهلت',
      'ثبت رسید و شماره پیگیری هنگام علامت‌گذاری به‌عنوان پرداخت‌شده',
      'هشدار سررسید نزدیک به پایان در داشبورد و یادآوری‌ها',
    ],
    highlightsEn: [
      'Scan bill barcodes to pre-fill amount and payment due date',
      'Attach receipt references when marking bills paid',
      'Automatic due-date alerts before deadlines expire',
    ],
    icon: Zap,
  },
  {
    id: 'assets',
    targetModule: 'assets',
    titleFa: 'اموال، لوازم منزل و گارانتی‌ها',
    titleEn: 'Appliances, Assets & Warranties',
    subtitleFa: 'شناسنامه کامل لوازم و هشدار انقضای گارانتی',
    subtitleEn: 'Full appliance registry & warranty countdowns',
    descriptionFa:
      'اطلاعات کامل لوازم خانه شامل برند، مدل، شماره سریال، محل قرارگیری و تاریخ پایان گارانتی را برای دسترسی سریع در همه زمان‌ها نگهداری کنید.',
    descriptionEn:
      'Catalog home appliances with room location, brand, model, serial number, and warranty expiration tracking.',
    highlightsFa: [
      'هشدار خودکار ۳۰ روز پیش از پایان اعتبار گارانتی دستگاه‌ها',
      'ارسال خودکار دستگاه به بخش تعمیرات هنگام تغییر وضعیت به «نیاز به تعمیر»',
      'جستجو و فیلتر سریع بر اساس اتاق و دسته‌بندی',
    ],
    highlightsEn: [
      'Proactive alerts 30 days prior to warranty expiration',
      'Switching status to In Repair creates a repair ticket automatically',
      'Instant filtering by room and appliance category',
    ],
    icon: Tv2,
  },
  {
    id: 'maintenance',
    targetModule: 'maintenance',
    titleFa: 'تعمیرات و سرویس‌های دوره‌ای',
    titleEn: 'Repairs & Periodic Maintenance',
    subtitleFa: 'مدیریت خرابی‌ها تا سرویس فصلی دستگاه‌ها',
    subtitleEn: 'Track repair tickets & recurring upkeep',
    descriptionFa:
      'مشکلات و خرابی‌های خانه را با اولویت و مشخصات تعمیرکار پیگیری کنید و زمان‌بندی سرویس‌های فصلی مثل تعویض فیلترها را تنظیم نمایید.',
    descriptionEn:
      'Log repair issues with technician contacts and costs alongside recurring seasonal maintenance schedules.',
    highlightsFa: [
      'ثبت وضعیت گام‌به‌گام از گزارش خرابی تا تکمیل و هزینه تعمیر',
      'زمان‌بندی سرویس‌های دوره‌ای با محاسبه خودکار نوبت بعدی',
      'اتصال مستقیم به فهرست لوازم ثبت‌شده خانه',
    ],
    highlightsEn: [
      'Step-by-step repair status tracking with technician & cost logs',
      'Periodic maintenance schedules with automatic next-due dates',
      'Linked directly to registered home appliances',
    ],
    icon: Wrench,
  },
  {
    id: 'documents',
    targetModule: 'documents',
    titleFa: 'اسناد، مدارک و ضمانت‌نامه‌ها',
    titleEn: 'Documents & Warranty Vault',
    subtitleFa: 'بایگانی امن مدارک با دوربین و بارگذاری فایل',
    subtitleEn: 'Digital vault with camera capture & upload',
    descriptionFa:
      'تصویر یا فایل سند خانه، اجاره‌نامه، بیمه‌نامه و برگه‌های گارانتی را مستقیماً با دوربین گوشی ثبت یا بارگذاری و دسته‌بندی کنید.',
    descriptionEn:
      'Capture documents via camera or upload deeds, insurance policies, invoices, and warranty cards for instant access.',
    highlightsFa: [
      'امکان عکس‌برداری مستقیم با دوربین یا بارگذاری تصویر و فایل',
      'نمایش و بازبینی سریع مدارک در محیط امن بدون نیاز به جستجو در گالری',
      'دسته‌بندی مشخص اسناد ملکی، ضمانت‌نامه و قبوض',
    ],
    highlightsEn: [
      'Built-in camera capture and file upload support',
      'Organized categories for deeds, warranties, and receipts',
      'Clean preview vault accessible across devices',
    ],
    icon: FileText,
  },
  {
    id: 'family',
    targetModule: 'family',
    titleFa: 'اعضای خانواده و کد دعوت ۱۶ رقمی',
    titleEn: 'Family Members & 16-Char Invites',
    subtitleFa: 'مدیریت سطح دسترسی و عضویت با لینک اختصاصی',
    subtitleEn: 'Role-based access & secure invite links',
    descriptionFa:
      'برای اعضای خانواده لینک دعوت اختصاصی ۱۶ کاراکتری بسازید، مشخص کنید لینک برای چه کسی ایجاد شده و سطح دسترسی هر عضو را مدیریت کنید.',
    descriptionEn:
      'Generate 16-character alphanumeric + symbol invite links tailored per recipient and manage Owner, Admin, and Member permissions.',
    highlightsFa: [
      'کد دعوت امن ۱۶ رقمی ترکیبی با نمایش نام دعوت‌شده و دعوت‌کننده',
      'امکان ویرایش، حذف یا بازنشانی رمز عبور اعضا توسط مدیر خانه',
      'همگام‌سازی فوری اعضای پیوسته در تمامی بخش‌های خانه',
    ],
    highlightsEn: [
      'Secure 16-character invite codes tracking recipient & sender',
      'Edit, remove, or reset member access directly by home admins',
      'Instant membership sync across tasks, bills & shopping lists',
    ],
    icon: Users,
  },
  {
    id: 'assistant',
    targetModule: 'assistant',
    titleFa: 'دستیار هوشمند و تنظیمات شخصی‌سازی',
    titleEn: 'Smart Advisor, Themes & Excel Export',
    subtitleFa: 'مشاور هوشمند خانه، ۶ تم اختصاصی و خروجی اکسل',
    subtitleEn: 'AI advisor, 6 curated themes & Excel reports',
    descriptionFa:
      'از دستیار هوشمند برای مدیریت وظایف و نگهداری لوازم کمک بگیرید و در بخش تنظیمات از بین ۶ تم اختصاصی، شخصی‌سازی رنگ، صدای اعلان و خروجی اکسل استفاده کنید.',
    descriptionEn:
      'Ask the Home Advisor to log tasks or diagnose appliances, and visit Settings for 6 themes, custom colors, alert chimes, Excel export, and this guide anytime.',
    highlightsFa: [
      '۶ تم اختصاصی با حالت روز/شب و شخصی‌سازی رنگ و گوشه‌ها',
      'خروجی کامل اکسل (.xlsx) از مخارج، قبوض، خرید، انبارک و وظایف',
      'دسترسی دائمی به همین آموزش از بخش تنظیمات برنامه',
    ],
    highlightsEn: [
      '6 dedicated Light/Dark themes plus custom color & corner controls',
      'Full multi-sheet Excel (.xlsx) report export of home data',
      'Replay this interactive guide anytime inside Settings',
    ],
    icon: Sparkles,
  },
];

interface OnboardingTutorialModalProps {
  isOpen: boolean;
  initialStepIndex?: number;
  language: AppLanguage;
  initialDoNotShowAgain: boolean;
  onClose: (doNotShowAgain: boolean) => void;
  onNavigateModule: (mod: NavigationModule) => void;
}

const MotionStageScene: React.FC<{
  stepId: string;
  isEn: boolean;
  prefersReducedMotion: boolean;
}> = ({ stepId, isEn, prefersReducedMotion }) => {
  const pulseTransition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 2.2, repeat: Infinity, repeatType: 'reverse' as const, ease: 'easeInOut' as const };

  switch (stepId) {
    case 'dashboard':
      return (
        <div className="w-full h-full flex flex-col justify-between gap-3 p-4">
          <div className="grid grid-cols-3 gap-2.5">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="p-3 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)]"
            >
              <div className="text-[10px] text-[var(--hy-text-muted)]">
                {isEn ? 'Monthly Spend' : 'مخارج ماه'}
              </div>
              <div className="text-xs font-bold text-[var(--hy-text)] mt-1 tabular-nums">
                {isEn ? '12.4M' : '۱۲٫۴ میلیون'}
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.08 }}
              className="p-3 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)]"
            >
              <div className="text-[10px] text-[var(--hy-text-muted)] flex items-center gap-1">
                <Wallet className="w-3 h-3 text-[var(--hy-primary)]" />
                <span>{isEn ? 'Petty Cash' : 'باقی‌مانده تنخواه'}</span>
              </div>
              <div className="text-xs font-bold text-[var(--hy-success-text)] mt-1 tabular-nums">
                {isEn ? '3.8M' : '۳٫۸ میلیون'}
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.16 }}
              className="p-3 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)]"
            >
              <div className="text-[10px] text-[var(--hy-text-muted)] flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-[var(--hy-primary)]" />
                <span>{isEn ? 'Next Month' : 'پیش‌بینی آینده'}</span>
              </div>
              <div className="text-xs font-bold text-[var(--hy-primary)] mt-1 tabular-nums">
                {isEn ? '13.1M' : '۱۳٫۱ میلیون'}
              </div>
            </motion.div>
          </div>

          <div className="flex-1 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] text-[var(--hy-text-muted)]">
              <span>{isEn ? 'Moving Average Forecast' : 'روند بودجه و پیش‌بینی هوشمند'}</span>
              <span className="font-semibold text-[var(--hy-primary)]">SMA</span>
            </div>
            <div className="flex items-end gap-2 h-20 pt-2">
              {[0.45, 0.62, 0.54, 0.72, 0.68, 0.84].map((ratio, idx) => (
                <motion.div
                  key={idx}
                  initial={{ scaleY: 0.15, opacity: 0.4 }}
                  animate={{
                    scaleY: idx === 5 && !prefersReducedMotion ? [ratio * 0.88, ratio] : ratio,
                    opacity: 1,
                  }}
                  transition={
                    idx === 5
                      ? pulseTransition
                      : { duration: 0.35, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }
                  }
                  style={{
                    transformOrigin: 'bottom',
                    backgroundColor: idx === 5 ? 'var(--hy-primary)' : 'var(--hy-border-strong)',
                  }}
                  className="flex-1 h-full rounded-t-md"
                />
              ))}
            </div>
          </div>
        </div>
      );

    case 'tasks':
      return (
        <div className="w-full h-full flex flex-col justify-center gap-2.5 p-4">
          {[
            {
              step: '01',
              label: isEn ? 'Task Assigned' : 'وظیفه و لیست خرید ثبت شد',
              sub: isEn ? 'Milk, Rice, Detergents' : 'شیر، برنج، شوینده · ارسال اعلان',
              accent: 'var(--hy-primary)',
            },
            {
              step: '02',
              label: isEn ? 'Receipt Scanned / Purchased' : 'اسکن فاکتور یا تایید خرید انجام شد',
              sub: isEn ? 'Rows extracted automatically' : 'تشخیص خودکار نام کالا، تعداد و واحد',
              accent: 'var(--hy-secondary)',
            },
            {
              step: '03',
              label: isEn ? 'Pantry & Expense Updated' : 'ورود خودکار به انبارک و مخارج خانه',
              sub: isEn ? 'Stock + Financial ledger synced' : 'افزایش موجودی انبار + ثبت هزینه مالی',
              accent: '#16a34a',
            },
          ].map((row, i) => (
            <motion.div
              key={row.step}
              initial={{ opacity: 0, x: isEn ? -16 : 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.28, delay: i * 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-[#FFFFFF] shrink-0 tabular-nums"
                  style={{ backgroundColor: row.accent }}
                >
                  {isEn ? row.step : toPersianDigits(row.step)}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--hy-text)] truncate">
                    {row.label}
                  </div>
                  <div className="text-[11px] text-[var(--hy-text-muted)] truncate">{row.sub}</div>
                </div>
              </div>
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.25 + i * 0.14, duration: 0.2 }}
                className="w-5 h-5 rounded-md bg-emerald-500/15 text-[var(--hy-success-text)] flex items-center justify-center shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
              </motion.div>
            </motion.div>
          ))}
        </div>
      );

    case 'reminders':
      return (
        <div className="w-full h-full flex flex-col justify-center gap-2.5 p-4">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-[var(--hy-text-muted)]">
              {isEn ? 'Chronological Due Alerts' : 'تقویم زمانی سررسیدها'}
            </span>
            <motion.div
              animate={prefersReducedMotion ? undefined : { rotate: [-8, 8, -5, 5, 0] }}
              transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.5 }}
              className="w-7 h-7 rounded-lg bg-[var(--hy-primary-soft)] text-[var(--hy-primary)] flex items-center justify-center"
            >
              <Bell className="w-4 h-4" />
            </motion.div>
          </div>
          {[
            { title: isEn ? 'Electricity Bill Due' : 'سررسید قبض برق', tag: isEn ? 'Today' : 'امروز', tone: 'text-[var(--hy-warning-text)]' },
            { title: isEn ? 'Boiler Seasonal Check' : 'سرویس فصلی پکیج', tag: isEn ? '3 days' : '۳ روز دیگر', tone: 'text-[var(--hy-primary)]' },
            { title: isEn ? 'Refrigerator Warranty' : 'پایان گارانتی یخچال', tag: isEn ? '18 days' : '۱۸ روز دیگر', tone: 'text-[var(--hy-text-muted)]' },
          ].map((item, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.12, duration: 0.24 }}
              className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)]"
            >
              <span className="text-xs font-semibold text-[var(--hy-text)]">{item.title}</span>
              <span className={`text-[11px] font-bold tabular-nums ${item.tone}`}>{item.tag}</span>
            </motion.div>
          ))}
        </div>
      );

    case 'finance':
      return (
        <div className="w-full h-full flex flex-col justify-between gap-3 p-4">
          <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)]">
            <div>
              <div className="text-[11px] text-[var(--hy-text-muted)]">
                {isEn ? 'Category Auto-Match' : 'تشخیص هوشمند تنخواه و خرید'}
              </div>
              <div className="text-xs font-bold text-[var(--hy-text)] mt-0.5">
                {isEn ? 'Petty Cash Deposit · Grocery Expense' : 'واریز به تنخواه · مخارج خرید منزل'}
              </div>
            </div>
            <Receipt className="w-5 h-5 text-[var(--hy-primary)] shrink-0" />
          </div>

          <div className="flex-1 p-3 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] flex flex-col justify-between">
            <div className="text-[11px] text-[var(--hy-text-muted)]">
              {isEn ? 'Month-by-Month Slim Comparison' : 'مقایسه ماه‌به‌ماه مخارج (نمودار ظریف)'}
            </div>
            <div className="grid grid-cols-6 gap-3 items-end h-20 pt-2">
              {[0.52, 0.68, 0.44, 0.85, 0.61, 0.74].map((h, i) => (
                <div key={i} className="flex flex-col items-center justify-end h-full gap-1">
                  <motion.div
                    initial={{ scaleY: 0.1 }}
                    animate={{ scaleY: h }}
                    transition={{ duration: 0.35, delay: i * 0.07, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: 'bottom', backgroundColor: 'var(--hy-primary)' }}
                    className="w-2.5 h-full rounded-t-sm"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      );

    case 'services':
      return (
        <div className="w-full h-full flex flex-col justify-center gap-3 p-4">
          <div className="relative overflow-hidden p-4 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-[var(--hy-text)]">
              <span className="flex items-center gap-1.5">
                <ScanBarcode className="w-4 h-4 text-[var(--hy-primary)]" />
                <span>{isEn ? 'Utility Bill Barcode Scanner' : 'اسکنر بارکد قبوض خدماتی'}</span>
              </span>
              <span className="text-[11px] font-mono text-[var(--hy-text-muted)]" dir="ltr">
                4829104281
              </span>
            </div>

            <div className="relative h-12 rounded-lg bg-[var(--hy-surface-muted)] flex items-center justify-center gap-1 px-4 overflow-hidden">
              {[2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 2, 4, 1, 3, 2].map((w, i) => (
                <div
                  key={i}
                  style={{ width: `${w * 2}px` }}
                  className="h-7 bg-[var(--hy-text)] opacity-75 rounded-[1px]"
                />
              ))}
              {!prefersReducedMotion && (
                <motion.div
                  animate={{ y: [-20, 20, -20] }}
                  transition={{ duration: 2.0, repeat: Infinity, ease: 'easeInOut' }}
                  style={{ backgroundColor: 'var(--hy-primary)' }}
                  className="absolute inset-x-2 h-0.5 opacity-85"
                />
              )}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="flex items-center justify-between text-[11px] pt-1 text-[var(--hy-text-muted)] tabular-nums"
            >
              <span>{isEn ? 'Amount: 420,000 Toman' : 'مبلغ استخراج‌شده: ۴۲۰٬۰۰۰ تومان'}</span>
              <span className="text-[var(--hy-success-text)] font-semibold">
                {isEn ? 'Due: 1405/09/25' : 'مهلت: ۱۴۰۵/۰۹/۲۵'}
              </span>
            </motion.div>
          </div>
        </div>
      );

    case 'assets':
      return (
        <div className="w-full h-full flex flex-col justify-center gap-2.5 p-4">
          {[
            { name: isEn ? 'Bosch Washing Machine' : 'ماشین لباسشویی بوش', room: isEn ? 'Kitchen' : 'آشپزخانه', warranty: isEn ? '180 days left' : '۱۸۰ روز گارانتی' },
            { name: isEn ? 'Daikin Split AC' : 'کولر گازی اسپلیت', room: isEn ? 'Living Room' : 'پذیرایی', warranty: isEn ? '22 days alert' : 'هشدار ۲۲ روزه' },
          ].map((asset, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.14, duration: 0.25 }}
              className="p-3.5 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[var(--hy-primary-soft)] text-[var(--hy-primary)] flex items-center justify-center shrink-0">
                  <Tv2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[var(--hy-text)]">{asset.name}</div>
                  <div className="text-[11px] text-[var(--hy-text-muted)]">{asset.room}</div>
                </div>
              </div>
              <div className="text-[11px] font-semibold text-[var(--hy-primary)] tabular-nums">
                {asset.warranty}
              </div>
            </motion.div>
          ))}
        </div>
      );

    case 'maintenance':
      return (
        <div className="w-full h-full flex flex-col justify-center gap-3 p-4">
          <div className="p-3.5 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--hy-text)]">
                {isEn ? 'Boiler Pressure Check' : 'تنظیم فشار و سرویس پکیج'}
              </span>
              <Wrench className="w-4 h-4 text-[var(--hy-primary)]" />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              {[
                isEn ? 'Reported' : 'گزارش‌شده',
                isEn ? 'In Progress' : 'در حال انجام',
                isEn ? 'Completed' : 'تکمیل‌شده',
              ].map((stage, idx) => (
                <motion.div
                  key={stage}
                  initial={{ opacity: 0.45 }}
                  animate={{ opacity: idx <= 1 ? 1 : [0.55, 1, 0.55] }}
                  transition={idx === 2 ? pulseTransition : { duration: 0.3, delay: idx * 0.1 }}
                  className={`py-2 px-1.5 rounded-lg border font-semibold ${
                    idx === 1
                      ? 'bg-[var(--hy-primary-soft)] border-[var(--hy-primary-soft-border)] text-[var(--hy-primary)]'
                      : 'bg-[var(--hy-surface-muted)] border-[var(--hy-border)] text-[var(--hy-text-muted)]'
                  }`}
                >
                  {stage}
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      );

    case 'documents':
      return (
        <div className="w-full h-full flex flex-col justify-center gap-2.5 p-4">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-4 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--hy-primary-soft)] text-[var(--hy-primary)] flex items-center justify-center">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-[var(--hy-text)]">
                  {isEn ? 'Camera Scan & File Upload' : 'ثبت سند با دوربین یا بارگذاری فایل'}
                </div>
                <div className="text-[11px] text-[var(--hy-text-muted)] mt-0.5">
                  {isEn ? 'Deeds · Warranties · Insurance' : 'سند ملک · ضمانت‌نامه · بیمه‌نامه'}
                </div>
              </div>
            </div>
            <FileText className="w-5 h-5 text-[var(--hy-text-muted)] shrink-0" />
          </motion.div>
        </div>
      );

    case 'family':
      return (
        <div className="w-full h-full flex flex-col justify-center gap-3 p-4">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="p-3.5 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--hy-text)] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                <span>{isEn ? '16-Char Invite Code' : 'کد دعوت امن ۱۶ کاراکتری'}</span>
              </span>
              <span className="text-[11px] text-[var(--hy-text-muted)]">
                {isEn ? 'Role: Member' : 'سطح دسترسی: عضو'}
              </span>
            </div>
            <div
              dir="ltr"
              className="py-2 px-3 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] font-mono text-xs text-center tracking-wider text-[var(--hy-primary)]"
            >
              aK9#mP2@xQ7!vL4$
            </div>
            <div className="flex items-center justify-between text-[11px] text-[var(--hy-text-muted)]">
              <span>{isEn ? 'Sent by: Home Owner' : 'ارسال‌کننده: مالک خانه'}</span>
              <span>{isEn ? 'Edit / Revoke anytime' : 'امکان اصلاح و حذف کدها'}</span>
            </div>
          </motion.div>
        </div>
      );

    default:
      return (
        <div className="w-full h-full flex flex-col justify-center gap-2.5 p-4">
          <div className="grid grid-cols-2 gap-2.5">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] space-y-1.5"
            >
              <Sparkles className="w-4 h-4 text-[var(--hy-primary)]" />
              <div className="text-xs font-bold text-[var(--hy-text)]">
                {isEn ? 'Home Advisor' : 'دستیار هوشمند خانه'}
              </div>
              <div className="text-[11px] text-[var(--hy-text-muted)]">
                {isEn ? 'Voice & text quick actions' : 'ثبت سریع خرید و کارها با پیام'}
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="p-3 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] space-y-1.5"
            >
              <FileSpreadsheet className="w-4 h-4 text-[var(--hy-success-text)]" />
              <div className="text-xs font-bold text-[var(--hy-text)]">
                {isEn ? '6 Themes & Excel' : '۶ تم و خروجی اکسل'}
              </div>
              <div className="text-[11px] text-[var(--hy-text-muted)]">
                {isEn ? 'Light/Dark + Tutorial replay' : 'شخصی‌سازی کامل + آموزش همیشگی'}
              </div>
            </motion.div>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            {['#2D6A4F', '#C2593F', '#0E7490', '#7C3AED', '#EA580C', '#1E293B'].map((c, idx) => (
              <motion.span
                key={c}
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.15 + idx * 0.04 }}
                style={{ backgroundColor: c }}
                className="w-5 h-5 rounded-md border border-black/15"
              />
            ))}
          </div>
        </div>
      );
  }
};

export const OnboardingTutorialModal: React.FC<OnboardingTutorialModalProps> = ({
  isOpen,
  initialStepIndex = 0,
  language,
  initialDoNotShowAgain,
  onClose,
  onNavigateModule,
}) => {
  const isEn = language === 'en';
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [stepIndex, setStepIndex] = useState<number>(initialStepIndex);
  const [doNotShowAgain, setDoNotShowAgain] = useState<boolean>(initialDoNotShowAgain);
  const [direction, setDirection] = useState<number>(1);

  useEffect(() => {
    if (isOpen) {
      const safeIndex = Math.max(0, Math.min(ONBOARDING_SECTIONS.length - 1, initialStepIndex));
      setStepIndex(safeIndex);
      setDoNotShowAgain(initialDoNotShowAgain);
    }
  }, [isOpen, initialStepIndex, initialDoNotShowAgain]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose(doNotShowAgain);
      } else if (e.key === 'ArrowRight') {
        if (isEn) {
          if (stepIndex < ONBOARDING_SECTIONS.length - 1) {
            setDirection(1);
            setStepIndex((i) => i + 1);
          }
        } else {
          if (stepIndex > 0) {
            setDirection(-1);
            setStepIndex((i) => i - 1);
          }
        }
      } else if (e.key === 'ArrowLeft') {
        if (isEn) {
          if (stepIndex > 0) {
            setDirection(-1);
            setStepIndex((i) => i - 1);
          }
        } else {
          if (stepIndex < ONBOARDING_SECTIONS.length - 1) {
            setDirection(1);
            setStepIndex((i) => i + 1);
          }
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isEn, stepIndex, doNotShowAgain, onClose]);

  if (!isOpen) return null;

  const current = ONBOARDING_SECTIONS[stepIndex] || ONBOARDING_SECTIONS[0];
  const Icon = current.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === ONBOARDING_SECTIONS.length - 1;
  const progressFraction = (stepIndex + 1) / ONBOARDING_SECTIONS.length;

  const goToStep = (nextIndex: number) => {
    setDirection(nextIndex >= stepIndex ? 1 : -1);
    setStepIndex(nextIndex);
  };

  const handleGoToModule = () => {
    onNavigateModule(current.targetModule);
    onClose(doNotShowAgain);
  };

  const slideOffset = isEn ? 28 : -28;

  return (
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      data-hy-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'HomeYar Interactive Guide' : 'راهنمای آموزشی بخش‌های خانه‌یار'}
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="hy-card w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        style={{ backgroundColor: 'var(--hy-surface)', color: 'var(--hy-text)' }}
      >
        {/* Top Bar: Title, Step Counter & Close */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--hy-border)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--hy-primary-soft)] text-[var(--hy-primary)] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--hy-text)] truncate">
                {isEn ? 'HomeYar Guided Tour' : 'آموزش گام‌به‌گام بخش‌های خانه‌یار'}
              </h2>
              <div className="text-[11px] text-[var(--hy-text-muted)] tabular-nums">
                {isEn
                  ? `Section ${stepIndex + 1} of ${ONBOARDING_SECTIONS.length}`
                  : `بخش ${toPersianDigits(stepIndex + 1)} از ${toPersianDigits(ONBOARDING_SECTIONS.length)}`}
                {' · '}
                {isEn ? current.titleEn : current.titleFa}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose(doNotShowAgain)}
            aria-label={isEn ? 'Close tutorial' : 'بستن آموزش'}
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Smooth GPU Progress Bar */}
        <div className="h-1 w-full bg-[var(--hy-surface-muted)] overflow-hidden">
          <motion.div
            animate={{ scaleX: progressFraction }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            style={{
              transformOrigin: isEn ? 'left' : 'right',
              backgroundColor: 'var(--hy-primary)',
            }}
            className="h-full w-full"
          />
        </div>

        {/* Main Content: Section Index Sidebar + Animated Showcase Stage */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-12">
          {/* Quick Section Selector Rail */}
          <div
            className="md:col-span-4 p-3 sm:p-4 border-b md:border-b-0 md:border-e bg-[var(--hy-surface-muted)] overflow-x-auto md:overflow-y-auto"
            style={{ borderColor: 'var(--hy-border)' }}
          >
            <div className="flex md:flex-col gap-1.5 min-w-max md:min-w-0">
              {ONBOARDING_SECTIONS.map((sec, idx) => {
                const SecIcon = sec.icon;
                const active = idx === stepIndex;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => goToStep(idx)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer shrink-0 text-start ${
                      active
                        ? 'bg-[var(--hy-surface-elevated)] text-[var(--hy-primary)] font-bold border border-[var(--hy-border-strong)] shadow-xs'
                        : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] hover:bg-[var(--hy-surface-elevated)]/60'
                    }`}
                  >
                    <span className="text-[11px] font-mono tabular-nums opacity-75 shrink-0">
                      {isEn
                        ? String(idx + 1).padStart(2, '0')
                        : toPersianDigits(String(idx + 1).padStart(2, '0'))}
                    </span>
                    <SecIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate whitespace-nowrap">
                      {isEn ? sec.titleEn : sec.titleFa}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Animated Motion Stage & Explanation */}
          <div className="md:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={current.id}
                initial={
                  prefersReducedMotion
                    ? false
                    : { opacity: 0, x: direction * slideOffset }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  prefersReducedMotion
                    ? undefined
                    : { opacity: 0, x: direction * -slideOffset }
                }
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-4"
              >
                {/* Live Motion Illustration Stage */}
                <div
                  className="h-52 rounded-2xl border overflow-hidden"
                  style={{
                    backgroundColor: 'var(--hy-surface-muted)',
                    borderColor: 'var(--hy-border)',
                  }}
                >
                  <MotionStageScene
                    stepId={current.id}
                    isEn={isEn}
                    prefersReducedMotion={prefersReducedMotion}
                  />
                </div>

                {/* Editorial Heading & Description */}
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[var(--hy-primary)]">
                    {isEn ? current.subtitleEn : current.subtitleFa}
                  </div>
                  <h3 className="text-lg font-extrabold text-[var(--hy-text)] text-balance">
                    {isEn ? current.titleEn : current.titleFa}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--hy-text-muted)] leading-relaxed">
                    {isEn ? current.descriptionEn : current.descriptionFa}
                  </p>
                </div>

                {/* Key Capabilities List */}
                <ul className="space-y-2 pt-1">
                  {(isEn ? current.highlightsEn : current.highlightsFa).map((point, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 text-xs text-[var(--hy-text)] leading-relaxed"
                    >
                      <span
                        className="w-4 h-4 rounded-md mt-0.5 flex items-center justify-center shrink-0 bg-[var(--hy-primary-soft)] text-[var(--hy-primary)]"
                      >
                        <Check className="w-3 h-3" />
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            </AnimatePresence>

            <div className="flex items-center justify-between pt-2 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={handleGoToModule}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>
                  {isEn ? 'Open this section now' : 'رفتن مستقیم به این بخش'}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>

              <span className="text-[11px] text-[var(--hy-text-muted)]">
                {isEn ? 'Always available in Settings' : 'همیشه قابل دسترس در تنظیمات'}
              </span>
            </div>
          </div>
        </div>

        {/* Footer: "Do Not Show Again" Checkbox + Step Navigation */}
        <div
          className="px-5 py-3.5 border-t bg-[var(--hy-surface-muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ borderColor: 'var(--hy-border)' }}
        >
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none min-h-[36px]">
            <input
              type="checkbox"
              checked={doNotShowAgain}
              onChange={(e) => setDoNotShowAgain(e.target.checked)}
              className="w-4 h-4 rounded accent-[var(--hy-primary)] cursor-pointer"
            />
            <span className="text-xs font-medium text-[var(--hy-text)]">
              {isEn
                ? 'Do not show this guide again on login'
                : 'عدم نمایش مجدد در ورودهای بعدی'}
            </span>
          </label>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => goToStep(stepIndex - 1)}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] text-[var(--hy-text)] hover:bg-[var(--hy-surface)] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              <span>{isEn ? 'Previous' : 'قبلی'}</span>
            </button>

            {isLast ? (
              <button
                type="button"
                onClick={() => onClose(doNotShowAgain)}
                className="hy-btn-primary px-5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Check className="w-4 h-4" />
                <span>{isEn ? 'Finish & Start' : 'پایان و شروع کار'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep(stepIndex + 1)}
                className="hy-btn-primary px-5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{isEn ? 'Next Section' : 'بخش بعدی'}</span>
                {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
