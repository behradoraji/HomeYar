import React, { useRef, useState } from 'react';
import {
  AppLanguage,
  Asset,
  CustomThemeOverrides,
  FinancialTransaction,
  Home,
  InventoryItem,
  MonthlyBudget,
  NotificationSettings,
  NotificationSoundTone,
  PanelTheme,
  SecuritySettings,
  ShoppingItem,
  TaskItem,
  ThemeMode,
  ThemeRadiusScale,
  UserRole,
  UtilityService,
} from '../../types';
import {
  CUSTOM_PRIMARY_SWATCHES,
  CUSTOM_SECONDARY_SWATCHES,
  getThemeConfig,
  PANEL_THEMES,
  resolveIsDarkMode,
} from '../../utils/theme';
import { playNotificationSound } from '../../utils/notificationSound';
import { exportHomeExcelReport } from '../../utils/exportReports';
import { toPersianDigits } from '../../utils/formatters';
import {
  BackupPreviewSummary,
  downloadHomeYarBackupFile,
  isEmbeddedIframe,
  parseAndValidateBackup,
  requestBrowserNotificationPermission,
  restoreFullBackup,
  triggerBrowserNotification,
} from '../../services/storageService';
import {
  Palette,
  Sun,
  Moon,
  Monitor,
  Eye,
  Check,
  X,
  Volume2,
  VolumeX,
  Bell,
  RefreshCw,
  Cloud,
  FileSpreadsheet,
  Trash2,
  Sparkles,
  CheckCircle2,
  ShieldAlert,
  SlidersHorizontal,
  RotateCcw,
  GraduationCap,
  PlayCircle,
  ExternalLink,
  AlertTriangle,
  Download,
  Upload,
  HardDriveDownload,
  ShieldCheck,
  Clock,
  LogOut,
} from 'lucide-react';
import { ONBOARDING_SECTIONS } from '../common/OnboardingTutorialModal';

interface SettingsModuleProps {
  language: AppLanguage;
  activeTheme: PanelTheme;
  activeThemeMode: ThemeMode;
  activeCustomTheme: CustomThemeOverrides;
  previewTheme: PanelTheme | null;
  previewThemeMode: ThemeMode | null;
  previewCustomTheme: CustomThemeOverrides | null;
  onStartPreview: (theme: PanelTheme, mode: ThemeMode, custom?: CustomThemeOverrides) => void;
  onCancelPreview: () => void;
  onApplyTheme: (theme: PanelTheme, mode: ThemeMode, custom?: CustomThemeOverrides) => void;
  onResetCustomTheme: () => void;
  notificationSettings: NotificationSettings;
  onUpdateNotificationSettings: (next: NotificationSettings) => void;
  securitySettings: SecuritySettings;
  onUpdateSecuritySettings: (next: SecuritySettings) => void;
  onLogout?: () => void;
  onboardingDismissed: boolean;
  onToggleOnboardingDismissed: (dismissed: boolean) => void;
  onOpenTutorial: (stepIndex?: number) => void;
  currentHome: Home;
  transactions: FinancialTransaction[];
  budget?: MonthlyBudget;
  utilities: UtilityService[];
  shoppingItems: ShoppingItem[];
  inventoryItems: InventoryItem[];
  tasks: TaskItem[];
  assets?: Asset[];
  currentUserRole?: UserRole;
  onOpenSyncModal: () => void;
  onOpenResetConfirm: () => void;
  onBackupRestored?: () => void;
  onShowToast?: (msg: string) => void;
}

type SettingsTab = 'theme' | 'notifications' | 'security' | 'data' | 'tutorial';

const SOUND_TONES: Array<{
  id: NotificationSoundTone;
  labelFa: string;
  labelEn: string;
  descFa: string;
  descEn: string;
}> = [
  {
    id: 'chime',
    labelFa: 'زنگ ملایم و گرم',
    labelEn: 'Warm Chime',
    descFa: 'آکورد دو‌نتی آرامش‌بخش',
    descEn: 'Soft two-note chime',
  },
  {
    id: 'bell',
    labelFa: 'زنگ شفاف کریستالی',
    labelEn: 'Crystal Bell',
    descFa: 'اعلان رسا و شفاف',
    descEn: 'Crisp high bell alert',
  },
  {
    id: 'soft',
    labelFa: 'پالس آرام',
    labelEn: 'Gentle Pulse',
    descFa: 'صدای کوتاه و بی‌مزاحمت',
    descEn: 'Subtle single tap',
  },
  {
    id: 'none',
    labelFa: 'بی‌صدا',
    labelEn: 'Silent',
    descFa: 'بدون پخش صدا',
    descEn: 'Visual only',
  },
];

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  language,
  activeTheme,
  activeThemeMode,
  activeCustomTheme,
  previewTheme,
  previewThemeMode,
  previewCustomTheme,
  onStartPreview,
  onCancelPreview,
  onApplyTheme,
  onResetCustomTheme,
  notificationSettings,
  onUpdateNotificationSettings,
  securitySettings,
  onUpdateSecuritySettings,
  onLogout,
  onboardingDismissed,
  onToggleOnboardingDismissed,
  onOpenTutorial,
  currentHome,
  transactions,
  budget,
  utilities,
  shoppingItems,
  inventoryItems,
  tasks,
  assets = [],
  currentUserRole = 'owner',
  onOpenSyncModal,
  onOpenResetConfirm,
  onBackupRestored,
  onShowToast,
}) => {
  const isEn = language === 'en';
  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';
  const [activeTab, setActiveTab] = useState<SettingsTab>('theme');
  const [customIdleInput, setCustomIdleInput] = useState<string>(() =>
    securitySettings.idleLogoutMinutes > 0 ? String(securitySettings.idleLogoutMinutes) : ''
  );
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupPreview, setBackupPreview] = useState<BackupPreviewSummary | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const effectiveTheme = previewTheme || activeTheme;
  const effectiveMode = previewThemeMode || activeThemeMode;
  const effectiveCustom = previewCustomTheme || activeCustomTheme;
  const isPreviewing = Boolean(previewTheme || previewThemeMode || previewCustomTheme);
  const hasCustomOverrides = Boolean(
    effectiveCustom.primaryColor ||
      effectiveCustom.secondaryColor ||
      effectiveCustom.canvasColor ||
      effectiveCustom.radiusScale
  );

  const activeThemeConfig = getThemeConfig(effectiveTheme);
  const isDarkNow = resolveIsDarkMode(effectiveMode);
  const activeThemePalette = isDarkNow
    ? activeThemeConfig.darkPreview
    : activeThemeConfig.lightPreview;

  const CANVAS_SWATCHES = isDarkNow
    ? [
        { hex: '#0E1311', labelFa: 'زمرد ذغالی' },
        { hex: '#090D16', labelFa: 'سرمه‌ای شب' },
        { hex: '#121110', labelFa: 'اسپرسو تیره' },
        { hex: '#0F172A', labelFa: 'ذغالی خنثی' },
      ]
    : [
        { hex: '#F6F7F5', labelFa: 'کتان روشن' },
        { hex: '#F9F7F5', labelFa: 'عاج ملایم' },
        { hex: '#F4F8FA', labelFa: 'یخی شفاف' },
        { hex: '#FFFFFF', labelFa: 'سفید خالص' },
      ];

  const handlePatchCustomTheme = (patch: Partial<CustomThemeOverrides>) => {
    const nextCustom: CustomThemeOverrides = {
      ...effectiveCustom,
      ...patch,
    };
    onStartPreview(effectiveTheme, effectiveMode, nextCustom);
  };

  const [updateCheckStatus, setUpdateCheckStatus] = useState<'idle' | 'checking' | 'latest' | 'ready'>('idle');
  const [browserPerm, setBrowserPerm] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const embeddedFrame = isEmbeddedIframe();

  const standaloneUrl =
    typeof window !== 'undefined' ? window.location.href : '/';

  const handleRequestBrowserPermission = async () => {
    const result = await requestBrowserNotificationPermission();
    setBrowserPerm(result.permission);
    const msg = isEn ? result.messageEn : result.messageFa;
    setNotifFeedback(msg);
    onShowToast?.(msg);
  };

  const handleTestDesktopNotification = async () => {
    await triggerBrowserNotification(
      isEn ? 'HomeYar Desktop Alert Test' : 'آزمایش اعلان دسکتاپ خانه‌یار',
      isEn
        ? 'Background system notifications are working properly.'
        : 'اعلان سیستمی مرورگر حتی در پس‌زمینه با موفقیت فعال است.',
      { tag: 'homeyar_test_notif', data: { module: 'settings' } }
    );
    onShowToast?.(
      isEn ? 'Test system notification sent.' : 'اعلان آزمایشی مرورگر ارسال شد.'
    );
  };

  const handleCheckUpdates = async () => {
    setUpdateCheckStatus('checking');
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.waiting) {
            setUpdateCheckStatus('ready');
            return;
          }
        }
      }
      setTimeout(() => {
        setUpdateCheckStatus('latest');
      }, 450);
    } catch {
      setUpdateCheckStatus('latest');
    }
  };

  const handleExportExcel = async () => {
    await exportHomeExcelReport({
      home: currentHome,
      language,
      transactions,
      budget,
      utilities,
      shoppingItems,
      inventoryItems,
      tasks,
      assets,
    });
    onShowToast?.(isEn ? 'Excel report exported.' : 'فایل گزارش اکسل با موفقیت دانلود شد.');
  };

  const handleDownloadBackup = () => {
    try {
      const info = downloadHomeYarBackupFile();
      setBackupError(null);
      onShowToast?.(
        isEn
          ? `Backup downloaded (${info.homesCount} homes, ${info.recordsCount} records).`
          : `فایل پشتیبان با موفقیت دانلود شد (${toPersianDigits(info.homesCount)} خانه و ${toPersianDigits(info.recordsCount)} رکورد).`
      );
    } catch {
      onShowToast?.(isEn ? 'Failed to generate backup file.' : 'خطا در ایجاد فایل پشتیبان.');
    }
  };

  const handleSelectBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupError(null);
    setBackupPreview(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const summary = parseAndValidateBackup(reader.result);
      if (!summary.valid) {
        setBackupError(summary.error || (isEn ? 'Invalid backup file.' : 'فایل پشتیبان معتبر نیست.'));
      } else {
        setBackupPreview(summary);
      }
    };
    reader.onerror = () => {
      setBackupError(isEn ? 'Could not read selected file.' : 'خواندن فایل انتخاب‌شده امکان‌پذیر نبود.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleConfirmRestoreBackup = () => {
    if (!backupPreview?.valid || !backupPreview.payload) return;
    try {
      const result = restoreFullBackup(backupPreview.payload);
      setBackupPreview(null);
      setBackupError(null);
      onBackupRestored?.();
      onShowToast?.(
        isEn
          ? `Restored ${result.homesCount} homes and ${result.recordsCount} records.`
          : `پشتیبان با موفقیت بارگذاری شد (${toPersianDigits(result.homesCount)} خانه و ${toPersianDigits(result.recordsCount)} رکورد).`
      );
    } catch {
      setBackupError(
        isEn ? 'Failed to restore backup data.' : 'بازیابی اطلاعات از فایل پشتیبان با خطا مواجه شد.'
      );
    }
  };

  const tabs: Array<{
    id: SettingsTab;
    icon: React.FC<{ className?: string }>;
    labelFa: string;
    labelEn: string;
  }> = [
    { id: 'theme', icon: Palette, labelFa: 'ظاهر و تم پنل', labelEn: 'Themes & Look' },
    { id: 'notifications', icon: Bell, labelFa: 'اعلان و صدا', labelEn: 'Alerts & Sound' },
    { id: 'security', icon: ShieldCheck, labelFa: 'امنیت و خروج خودکار', labelEn: 'Security & Exit' },
    { id: 'data', icon: FileSpreadsheet, labelFa: 'بکاپ و همگام‌سازی', labelEn: 'Backup & Data' },
    { id: 'tutorial', icon: GraduationCap, labelFa: 'آموزش بخش‌ها', labelEn: 'App Tour' },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-3.5 pb-12">
      {/* Compact Header & Tab Switcher */}
      <div className="hy-card p-3 sm:p-3.5 rounded-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--hy-primary-soft)] text-[var(--hy-primary)] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[var(--hy-text)] truncate">
                {isEn ? 'Settings & Appearance' : 'تنظیمات و شخصی‌سازی پنل'}
              </h2>
              <p className="text-[11px] text-[var(--hy-text-muted)] truncate">
                {isEn
                  ? 'Compact theme presets, desktop alerts, Excel export, and tour'
                  : 'تنظیم تم، رنگ‌ها، اعلان‌های دسکتاپ، خروجی اکسل و آموزش برنامه'}
              </p>
            </div>
          </div>

          {/* Appearance Mode Compact Segmented Switch */}
          <div className="hy-segmented shrink-0">
            {(
              [
                { id: 'light', icon: Sun, labelFa: 'روشن', labelEn: 'Light' },
                { id: 'dark', icon: Moon, labelFa: 'تاریک', labelEn: 'Dark' },
                { id: 'system', icon: Monitor, labelFa: 'خودکار', labelEn: 'Auto' },
              ] as const
            ).map((modeOpt) => {
              const Icon = modeOpt.icon;
              const isSelected = effectiveMode === modeOpt.id;
              return (
                <button
                  key={modeOpt.id}
                  type="button"
                  onClick={() => {
                    if (isPreviewing) {
                      onStartPreview(effectiveTheme, modeOpt.id, effectiveCustom);
                    } else {
                      onApplyTheme(activeTheme, modeOpt.id, effectiveCustom);
                    }
                  }}
                  className={`hy-segmented-btn flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    isSelected ? 'hy-segmented-btn-active' : ''
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{isEn ? modeOpt.labelEn : modeOpt.labelFa}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Clean Sub-Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-[var(--hy-border)]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  active
                    ? 'hy-btn-soft border border-[var(--hy-primary-soft-border)] text-[var(--hy-primary)]'
                    : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] hover:bg-[var(--hy-surface-muted)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? tab.labelEn : tab.labelFa}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Slim Preview Bar when Previewing */}
      {isPreviewing && (
        <div className="sticky top-16 z-30 px-3 py-2 rounded-xl bg-[var(--hy-surface-elevated)] border border-[var(--hy-primary)] shadow-md flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <Eye className="w-4 h-4 text-[var(--hy-primary)] shrink-0" />
            <span className="font-bold text-[var(--hy-text)]">
              {isEn ? 'Live Preview Active' : 'پیش‌نمایش زنده فعال است'}
            </span>
            <span className="text-[11px] text-[var(--hy-text-muted)] hidden sm:inline">
              {isEn ? '— click Apply to keep changes' : '— برای ذخیره نهایی دکمه اعمال را بزنید'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCancelPreview}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>{isEn ? 'Cancel' : 'انصراف'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onApplyTheme(effectiveTheme, effectiveMode, effectiveCustom);
                onShowToast?.(
                  isEn ? 'Theme applied successfully.' : 'تم و تنظیمات ظاهری با موفقیت ذخیره شد.'
                );
              }}
              className="hy-btn-primary flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer shadow-xs"
            >
              <Check className="w-3 h-3" />
              <span>{isEn ? 'Apply' : 'اعمال نهایی'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: COMPACT THEME STUDIO */}
      {activeTab === 'theme' && (
        <div className="space-y-3.5">
          {/* 6 Compact Preset Cards */}
          <section className="hy-card p-3.5 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                <h3 className="text-xs font-bold text-[var(--hy-text)]">
                  {isEn ? '9 Multi-Color Luxury Themes' : 'انتخاب از ۹ تم لوکس و چندرنگ'}
                </h3>
              </div>
              <span className="text-[10px] text-[var(--hy-text-subtle)]">
                {isEn ? 'Preview or apply with one click' : 'پیش‌نمایش یا اعمال فوری'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {PANEL_THEMES.map((themeItem) => {
                const isPreviewCard = previewTheme === themeItem.id;
                const isSavedCard = activeTheme === themeItem.id;
                const darkSample = resolveIsDarkMode(effectiveMode);
                const palette = darkSample ? themeItem.darkPreview : themeItem.lightPreview;

                return (
                  <div
                    key={themeItem.id}
                    className={`p-2.5 rounded-xl border bg-[var(--hy-surface-muted)] flex flex-col justify-between gap-2 transition-all ${
                      isPreviewCard || isSavedCard
                        ? 'border-[var(--hy-primary)] ring-1 ring-[var(--hy-primary)] bg-[var(--hy-surface-elevated)]'
                        : 'border-[var(--hy-border)] hover:border-[var(--hy-border-strong)]'
                    }`}
                  >
                    {/* Crisp 5-Tone Luxury Color & Hero Strip */}
                    <div
                      className="h-7 rounded-lg overflow-hidden flex border"
                      style={{ borderColor: `${palette.text}22` }}
                    >
                      <div
                        className="flex-1"
                        style={{
                          background: `linear-gradient(135deg, ${palette.heroFrom}, ${palette.heroTo})`,
                        }}
                      />
                      <div className="w-5" style={{ backgroundColor: palette.canvas }} />
                      <div className="w-4" style={{ backgroundColor: palette.primary }} />
                      <div className="w-4" style={{ backgroundColor: palette.secondary }} />
                      <div className="w-4" style={{ backgroundColor: palette.accent }} />
                    </div>

                    {/* Title + Contrast-Safe Active Tag */}
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h4 className="font-bold text-[11px] text-[var(--hy-text)] truncate">
                          {isEn ? themeItem.labelEn : themeItem.labelFa}
                        </h4>
                        {(isSavedCard || isPreviewCard) && (
                          <span
                            className="text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0"
                            style={{
                              backgroundColor: isPreviewCard ? palette.secondary : palette.primary,
                              color: isPreviewCard ? '#101520' : palette.primaryContrast,
                            }}
                          >
                            {isPreviewCard ? (isEn ? 'Prev' : 'نمایش') : isEn ? 'Active' : 'فعلی'}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-[var(--hy-text-muted)] truncate mt-0.5">
                        {isEn ? themeItem.taglineEn : themeItem.taglineFa}
                      </p>
                    </div>

                    {/* Compact Actions */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onStartPreview(themeItem.id, effectiveMode, effectiveCustom)}
                        title={isEn ? 'Preview' : 'پیش‌نمایش'}
                        className="px-2 py-1 rounded-md text-[10px] font-semibold bg-[var(--hy-surface)] border border-[var(--hy-border)] hover:border-[var(--hy-primary)] text-[var(--hy-text)] cursor-pointer transition-colors"
                      >
                        <Eye className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyTheme(themeItem.id, effectiveMode, effectiveCustom);
                          onShowToast?.(
                            isEn
                              ? `${themeItem.labelEn} applied.`
                              : `تم «${themeItem.labelFa}» اعمال شد.`
                          );
                        }}
                        className={`flex-1 flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                          isSavedCard && !isPreviewing
                            ? 'hy-btn-soft border border-[var(--hy-primary-soft-border)]'
                            : 'hy-btn-primary'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5" />
                        <span>
                          {isSavedCard && !isPreviewing
                            ? isEn
                              ? 'Active'
                              : 'فعال'
                            : isEn
                              ? 'Apply'
                              : 'اعمال'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Compact Fine-Tune Color & Corner Strip */}
          <section className="hy-card p-3.5 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--hy-border)]">
              <div className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                <h3 className="text-xs font-bold text-[var(--hy-text)]">
                  {isEn ? 'Quick Color & Radius Tweaks' : 'شخصی‌سازی رنگ و گردی کارت‌ها'}
                </h3>
              </div>

              <div className="flex items-center gap-1.5">
                {hasCustomOverrides && (
                  <button
                    type="button"
                    onClick={() => {
                      onResetCustomTheme();
                      onShowToast?.(
                        isEn ? 'Colors reset to defaults.' : 'رنگ‌ها به پیش‌فرض تم بازگشت.'
                      );
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-danger-soft)] hover:text-[var(--hy-danger-text)] text-[var(--hy-text-muted)] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isEn ? 'Reset' : 'بازنشانی'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onApplyTheme(effectiveTheme, effectiveMode, effectiveCustom);
                    onShowToast?.(
                      isEn ? 'Customization saved.' : 'شخصی‌سازی ظاهری ذخیره و اعمال شد.'
                    );
                  }}
                  className="hy-btn-primary flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer shadow-xs"
                >
                  <Check className="w-3 h-3" />
                  <span>{isEn ? 'Save' : 'ذخیره تغییرات'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {/* Primary Color */}
              <div className="p-2.5 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-bold text-[var(--hy-text)]">
                    {isEn ? 'Primary Color' : 'رنگ اصلی'}
                  </span>
                  <div className="flex items-center gap-1">
                    {effectiveCustom.primaryColor && (
                      <button
                        type="button"
                        onClick={() => handlePatchCustomTheme({ primaryColor: undefined })}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--hy-surface)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] border border-[var(--hy-border)] cursor-pointer"
                      >
                        {isEn ? 'Auto' : 'پیش‌فرض'}
                      </button>
                    )}
                    <input
                      type="color"
                      aria-label={isEn ? 'Pick primary color' : 'انتخاب رنگ اصلی'}
                      value={effectiveCustom.primaryColor || activeThemePalette.primary}
                      onChange={(e) => handlePatchCustomTheme({ primaryColor: e.target.value })}
                      className="w-5 h-5 rounded border border-[var(--hy-border-strong)] bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {CUSTOM_PRIMARY_SWATCHES.map((sw) => {
                    const isSelected =
                      (effectiveCustom.primaryColor || '').toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        title={isEn ? sw.labelEn : sw.labelFa}
                        onClick={() => handlePatchCustomTheme({ primaryColor: sw.hex })}
                        className={`w-4 h-4 rounded-md cursor-pointer transition-transform ${
                          isSelected ? 'ring-2 ring-offset-1 ring-[var(--hy-text)] scale-110' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Secondary Color */}
              <div className="p-2.5 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-bold text-[var(--hy-text)]">
                    {isEn ? 'Accent Color' : 'رنگ مکمل'}
                  </span>
                  <div className="flex items-center gap-1">
                    {effectiveCustom.secondaryColor && (
                      <button
                        type="button"
                        onClick={() => handlePatchCustomTheme({ secondaryColor: undefined })}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--hy-surface)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] border border-[var(--hy-border)] cursor-pointer"
                      >
                        {isEn ? 'Auto' : 'پیش‌فرض'}
                      </button>
                    )}
                    <input
                      type="color"
                      aria-label={isEn ? 'Pick secondary color' : 'انتخاب رنگ مکمل'}
                      value={effectiveCustom.secondaryColor || activeThemePalette.secondary}
                      onChange={(e) => handlePatchCustomTheme({ secondaryColor: e.target.value })}
                      className="w-5 h-5 rounded border border-[var(--hy-border-strong)] bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {CUSTOM_SECONDARY_SWATCHES.map((sw) => {
                    const isSelected =
                      (effectiveCustom.secondaryColor || '').toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        title={isEn ? sw.labelEn : sw.labelFa}
                        onClick={() => handlePatchCustomTheme({ secondaryColor: sw.hex })}
                        className={`w-4 h-4 rounded-md cursor-pointer transition-transform ${
                          isSelected ? 'ring-2 ring-offset-1 ring-[var(--hy-text)] scale-110' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Canvas Tint */}
              <div className="p-2.5 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-bold text-[var(--hy-text)]">
                    {isEn ? 'Canvas Tint' : 'پس‌زمینه پنل'}
                  </span>
                  <div className="flex items-center gap-1">
                    {effectiveCustom.canvasColor && (
                      <button
                        type="button"
                        onClick={() => handlePatchCustomTheme({ canvasColor: undefined })}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--hy-surface)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] border border-[var(--hy-border)] cursor-pointer"
                      >
                        {isEn ? 'Auto' : 'پیش‌فرض'}
                      </button>
                    )}
                    <input
                      type="color"
                      aria-label={isEn ? 'Pick background color' : 'انتخاب رنگ پس‌زمینه'}
                      value={effectiveCustom.canvasColor || activeThemePalette.canvas}
                      onChange={(e) => handlePatchCustomTheme({ canvasColor: e.target.value })}
                      className="w-5 h-5 rounded border border-[var(--hy-border-strong)] bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {CANVAS_SWATCHES.map((sw) => {
                    const isSelected =
                      (effectiveCustom.canvasColor || '').toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.labelFa}
                        onClick={() => handlePatchCustomTheme({ canvasColor: sw.hex })}
                        className={`w-4 h-4 rounded-md border border-[var(--hy-border-strong)] cursor-pointer transition-transform ${
                          isSelected ? 'ring-2 ring-offset-1 ring-[var(--hy-text)] scale-110' : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Corner Roundness */}
              <div className="p-2.5 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2">
                <span className="block text-[11px] font-bold text-[var(--hy-text)]">
                  {isEn ? 'Card Corners' : 'فرم گوشه کارت‌ها'}
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'compact', labelFa: 'کلاسیک', labelEn: 'Crisp' },
                      { id: 'balanced', labelFa: 'متعادل', labelEn: 'Normal' },
                      { id: 'rounded', labelFa: 'نرم', labelEn: 'Soft' },
                    ] as Array<{ id: ThemeRadiusScale; labelFa: string; labelEn: string }>
                  ).map((opt) => {
                    const active = (effectiveCustom.radiusScale || 'balanced') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handlePatchCustomTheme({ radiusScale: opt.id })}
                        className={`py-1 px-1.5 rounded-md text-[10px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'hy-btn-primary shadow-xs'
                            : 'bg-[var(--hy-surface)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] border border-[var(--hy-border)]'
                        }`}
                      >
                        {isEn ? opt.labelEn : opt.labelFa}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: NOTIFICATIONS & SOUND */}
      {activeTab === 'notifications' && (
        <div className="space-y-3.5">
          {/* Desktop / Background Browser Notifications */}
          <section className="hy-card p-4 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--hy-primary-soft)] text-[var(--hy-primary)] flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-[var(--hy-text)]">
                    {isEn
                      ? 'Desktop & Background Browser Alerts'
                      : 'اعلان دسکتاپ و پس‌زمینه مرورگر'}
                  </h3>
                  <p className="text-[11px] text-[var(--hy-text-muted)]">
                    {isEn
                      ? 'Get instant system popups when someone assigns you a task or shopping item, even in background tabs'
                      : 'هنگام ثبت وظیفه یا خرید جدید توسط سایر اعضا، حتی در تب پس‌زمینه اعلان سیستمی دریافت کنید'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {browserPerm === 'granted' ? (
                  <>
                    <span className="hy-badge-success inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Active' : 'فعال است'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleTestDesktopNotification}
                      className="hy-btn-primary px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {isEn ? 'Send Test Alert' : 'ارسال اعلان آزمایشی'}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleRequestBrowserPermission}
                    disabled={browserPerm === 'unsupported'}
                    className="hy-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>
                      {isEn ? 'Enable Desktop Alerts' : 'فعال‌سازی اعلان دسکتاپ'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Clear Iframe / Blocked Guidance */}
            {(embeddedFrame && browserPerm !== 'granted') && (
              <div className="hy-alert-warning p-3 rounded-lg flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 text-[11px] text-[var(--hy-text)] min-w-0 flex-1">
                  <AlertTriangle className="w-4 h-4 text-[var(--hy-warning)] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      {isEn
                        ? 'Embedded preview blocks desktop permission prompts'
                        : 'محدودیت پیش‌نمایش داخلی مرورگر'}
                    </div>
                    <p className="text-[var(--hy-text-muted)] mt-0.5">
                      {isEn
                        ? 'Open HomeYar in a standalone browser tab to grant notification permission.'
                        : 'مرورگرها درون قاب پیش‌نمایش اجازه نمایش اعلان دسکتاپ نمی‌دهند. برای فعال‌سازی دائمی، برنامه را در تب مستقل باز کنید.'}
                    </p>
                  </div>
                </div>

                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hy-btn-warning inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Open Standalone Tab' : 'باز کردن در تب مستقل'}</span>
                </a>
              </div>
            )}

            {notifFeedback && browserPerm !== 'granted' && !embeddedFrame && (
              <div className="px-3 py-2 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-[11px] text-[var(--hy-text-muted)]">
                {notifFeedback}
              </div>
            )}
          </section>

          {/* Compact Sound Settings */}
          <section className="hy-card p-4 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--hy-border)]">
              <div className="flex items-center gap-2">
                {notificationSettings.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[var(--hy-primary)]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[var(--hy-text-subtle)]" />
                )}
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-[var(--hy-text)]">
                    {isEn ? 'Alert Sound & Tone' : 'صدای اعلان و پاپاپ'}
                  </h3>
                  <p className="text-[11px] text-[var(--hy-text-muted)]">
                    {isEn ? 'Audio chime played on incoming items' : 'انتخاب زنگ هنگام دریافت وظیفه یا خرید جدید'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    playNotificationSound(
                      notificationSettings.tone === 'none' ? 'chime' : notificationSettings.tone,
                      true
                    )
                  }
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] text-[var(--hy-text)] cursor-pointer"
                >
                  <Volume2 className="w-3 h-3 text-[var(--hy-primary)]" />
                  <span>{isEn ? 'Test' : 'تست صدا'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateNotificationSettings({
                      ...notificationSettings,
                      soundEnabled: !notificationSettings.soundEnabled,
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                    notificationSettings.soundEnabled
                      ? 'hy-btn-primary'
                      : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)]'
                  }`}
                >
                  {notificationSettings.soundEnabled
                    ? isEn
                      ? 'On'
                      : 'صدا فعال'
                    : isEn
                      ? 'Muted'
                      : 'بی‌صدا'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SOUND_TONES.map((tone) => {
                const selected = notificationSettings.tone === tone.id;
                return (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => {
                      onUpdateNotificationSettings({
                        ...notificationSettings,
                        tone: tone.id,
                        soundEnabled: tone.id !== 'none',
                      });
                      if (tone.id !== 'none') {
                        playNotificationSound(tone.id, true);
                      }
                    }}
                    className={`p-2.5 rounded-lg border text-start transition-all cursor-pointer ${
                      selected
                        ? 'bg-[var(--hy-primary-soft)] border-[var(--hy-primary-soft-border)]'
                        : 'bg-[var(--hy-surface-muted)] border-[var(--hy-border)] hover:border-[var(--hy-border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-[var(--hy-text)] truncate">
                        {isEn ? tone.labelEn : tone.labelFa}
                      </span>
                      {selected && <CheckCircle2 className="w-3.5 h-3.5 text-[var(--hy-primary)] shrink-0" />}
                    </div>
                    <div className="text-[10px] text-[var(--hy-text-muted)] mt-0.5 truncate">
                      {isEn ? tone.descEn : tone.descFa}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2.5: SECURITY, IDLE AUTO-LOGOUT & SIGN OUT */}
      {activeTab === 'security' && (
        <div className="space-y-3.5">
          <section className="hy-card p-4 sm:p-5 rounded-xl space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--hy-border)]">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[var(--hy-primary-soft)] text-[var(--hy-primary)] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="space-y-0.5">
                  <h3 className="text-xs sm:text-sm font-bold text-[var(--hy-text)]">
                    {isEn
                      ? 'Auto-Logout on Inactivity'
                      : 'خروج خودکار از برنامه هنگام عدم استفاده'}
                  </h3>
                  <p className="text-[11px] text-[var(--hy-text-muted)] leading-relaxed max-w-xl">
                    {isEn
                      ? 'Automatically sign out if no mouse, keyboard, or touch activity is detected for the selected period. A warning notification appears beforehand so you can stay signed in.'
                      : 'در صورتی که به مدت مشخصی هیچ تعاملی با برنامه نداشته باشید، ابتدا یک هشدار و اعلان برای شما ثبت و نمایش داده می‌شود و در صورت عدم پاسخ، به‌صورت خودکار از حساب خارج می‌شوید.'}
                  </p>
                </div>
              </div>

              <div className="text-xs font-bold text-[var(--hy-primary)] tabular-nums shrink-0">
                {securitySettings.idleLogoutMinutes > 0
                  ? isEn
                    ? `Active: ${securitySettings.idleLogoutMinutes} min`
                    : `فعال: ${toPersianDigits(securitySettings.idleLogoutMinutes)} دقیقه`
                  : isEn
                    ? 'Disabled'
                    : 'غیرفعال'}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-[11px] font-bold text-[var(--hy-text)]">
                {isEn ? 'Select Inactivity Duration' : 'انتخاب زمان عدم فعالیت تا خروج خودکار'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { minutes: 0, labelFa: 'غیرفعال', labelEn: 'Disabled' },
                  { minutes: 5, labelFa: '۵ دقیقه', labelEn: '5 min' },
                  { minutes: 15, labelFa: '۱۵ دقیقه', labelEn: '15 min' },
                  { minutes: 30, labelFa: '۳۰ دقیقه', labelEn: '30 min' },
                  { minutes: 60, labelFa: '۶۰ دقیقه', labelEn: '60 min' },
                ].map((opt) => {
                  const selected = securitySettings.idleLogoutMinutes === opt.minutes;
                  return (
                    <button
                      key={opt.minutes}
                      type="button"
                      onClick={() => {
                        setCustomIdleInput(opt.minutes > 0 ? String(opt.minutes) : '');
                        onUpdateSecuritySettings({
                          ...securitySettings,
                          idleLogoutMinutes: opt.minutes,
                        });
                        onShowToast?.(
                          opt.minutes === 0
                            ? isEn
                              ? 'Auto-logout disabled.'
                              : 'خروج خودکار غیرفعال شد.'
                            : isEn
                              ? `Auto-logout set to ${opt.minutes} minutes.`
                              : `خروج خودکار روی ${toPersianDigits(opt.minutes)} دقیقه تنظیم شد.`
                        );
                      }}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                        selected
                          ? 'hy-btn-soft border-[var(--hy-primary-soft-border)] text-[var(--hy-primary)]'
                          : 'bg-[var(--hy-surface-muted)] border-[var(--hy-border)] text-[var(--hy-text)] hover:border-[var(--hy-border-strong)]'
                      }`}
                    >
                      {isEn ? opt.labelEn : opt.labelFa}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2">
                <label className="block text-[11px] font-bold text-[var(--hy-text)]">
                  {isEn ? 'Custom Timeout (minutes, 1–240)' : 'زمان دلخواه به دقیقه (۱ تا ۲۴۰)'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={240}
                    dir="ltr"
                    value={customIdleInput}
                    onChange={(e) => setCustomIdleInput(e.target.value)}
                    placeholder={isEn ? 'e.g. 20' : 'مثلاً 20'}
                    className="hy-input flex-1 px-3 py-2 text-xs rounded-xl font-mono tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const parsed = Math.max(0, Math.min(240, Math.round(Number(customIdleInput) || 0)));
                      setCustomIdleInput(parsed > 0 ? String(parsed) : '');
                      onUpdateSecuritySettings({
                        ...securitySettings,
                        idleLogoutMinutes: parsed,
                      });
                      onShowToast?.(
                        parsed === 0
                          ? isEn
                            ? 'Auto-logout disabled.'
                            : 'خروج خودکار غیرفعال شد.'
                          : isEn
                            ? `Custom auto-logout saved (${parsed} min).`
                            : `زمان خروج خودکار روی ${toPersianDigits(parsed)} دقیقه ذخیره شد.`
                      );
                    }}
                    className="hy-btn-primary px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {isEn ? 'Save' : 'ثبت زمان'}
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2">
                <label className="block text-[11px] font-bold text-[var(--hy-text)]">
                  {isEn
                    ? 'Pre-Logout Warning Notification Lead Time'
                    : 'زمان هشدار و اعلان پیش از خروج خودکار'}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[15, 30, 60].map((sec) => {
                    const active = securitySettings.idleWarningSeconds === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => {
                          onUpdateSecuritySettings({
                            ...securitySettings,
                            idleWarningSeconds: sec,
                          });
                          onShowToast?.(
                            isEn
                              ? `Warning notice set to ${sec}s before logout.`
                              : `هشدار پیش از خروج روی ${toPersianDigits(sec)} ثانیه تنظیم شد.`
                          );
                        }}
                        className={`py-2 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors tabular-nums ${
                          active
                            ? 'hy-btn-primary border-transparent'
                            : 'bg-[var(--hy-surface)] border-[var(--hy-border)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                        }`}
                      >
                        {isEn ? `${sec} sec` : `${toPersianDigits(sec)} ثانیه`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {onLogout && (
            <section className="hy-card p-4 sm:p-5 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--hy-danger-soft)] border border-[var(--hy-danger-border)] text-[var(--hy-danger-text)] flex items-center justify-center shrink-0">
                  <LogOut className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-[var(--hy-text)]">
                    {isEn ? 'Sign Out of HomeYar' : 'خروج از برنامه و حساب کاربری'}
                  </h3>
                  <p className="text-[11px] text-[var(--hy-text-muted)] mt-0.5">
                    {isEn
                      ? 'End your current session safely on this device and return to the sign-in screen.'
                      : 'بستن امن نشست فعلی روی این دستگاه و بازگشت به صفحه ورود'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="hy-btn-danger flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isEn ? 'Sign Out Now' : 'خروج از برنامه'}</span>
              </button>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: BACKUP, EXCEL EXPORT, SYNC & DANGER ZONE */}
      {activeTab === 'data' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Full JSON Backup & Restore */}
          <div className="md:col-span-2 hy-card p-4 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--hy-primary-soft)] text-[var(--hy-primary)] flex items-center justify-center shrink-0">
                  <HardDriveDownload className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-[var(--hy-text)]">
                    {isEn ? 'Full Backup & Restore (.json)' : 'پشتیبان‌گیری کامل و بارگذاری مجدد (Backup / Restore)'}
                  </h3>
                  <p className="text-[11px] text-[var(--hy-text-muted)]">
                    {isEn
                      ? 'Save a complete JSON snapshot of all homes, transactions, assets, tasks, vehicles, and settings — restore anytime'
                      : 'دریافت فایل پشتیبان کامل از تمامی خانه‌ها، مالی، اقساط، خودروها، وظایف، اسناد و تنظیمات و بازیابی سریع در هر زمان'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  ref={backupFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleSelectBackupFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="hy-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Download Backup' : 'دریافت فایل پشتیبان'}</span>
                </button>
                {isAdminOrOwner && (
                  <button
                    type="button"
                    onClick={() => backupFileInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] border border-[var(--hy-border)] hover:border-[var(--hy-primary-soft-border)] text-[var(--hy-text)] cursor-pointer transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                    <span>{isEn ? 'Restore from File' : 'بارگذاری از فایل پشتیبان'}</span>
                  </button>
                )}
              </div>
            </div>

            {backupError && (
              <div className="hy-alert-danger p-2.5 rounded-lg text-[11px] flex items-center justify-between gap-2">
                <span>{backupError}</span>
                <button
                  type="button"
                  onClick={() => setBackupError(null)}
                  className="p-0.5 cursor-pointer opacity-75 hover:opacity-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {backupPreview?.valid && (
              <div className="p-3 rounded-lg bg-[var(--hy-primary-soft)] border border-[var(--hy-primary-soft-border)] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 text-[11px] text-[var(--hy-text)]">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                    <span>
                      {isEn ? 'Backup File Ready to Restore' : 'فایل پشتیبان معتبر و آماده بارگذاری است'}
                    </span>
                  </div>
                  <div className="text-[var(--hy-text-muted)] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span>
                      {isEn ? 'Homes:' : 'تعداد خانه‌ها:'}{' '}
                      <strong className="text-[var(--hy-text)]">
                        {isEn ? backupPreview.homesCount : toPersianDigits(backupPreview.homesCount)}
                      </strong>
                    </span>
                    <span>
                      {isEn ? 'Total records:' : 'تعداد رکوردها:'}{' '}
                      <strong className="text-[var(--hy-text)]">
                        {isEn ? backupPreview.recordsCount : toPersianDigits(backupPreview.recordsCount)}
                      </strong>
                    </span>
                    {backupPreview.exportedAt && (
                      <span>
                        {isEn ? 'Date:' : 'تاریخ ایجاد:'}{' '}
                        <strong className="text-[var(--hy-text)]">
                          {new Date(backupPreview.exportedAt).toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                        </strong>
                      </span>
                    )}
                    {backupPreview.homeNames.length > 0 && (
                      <span>
                        ({backupPreview.homeNames.join('، ')})
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-[var(--hy-text)] font-semibold">
                    {isEn
                      ? 'Confirming will replace current local data with this backup.'
                      : 'با تأیید، داده‌های فعلی پنل با اطلاعات این فایل پشتیبان جایگزین و بارگذاری می‌شود.'}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setBackupPreview(null)}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--hy-surface)] border border-[var(--hy-border)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] cursor-pointer"
                  >
                    {isEn ? 'Cancel' : 'انصراف'}
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRestoreBackup}
                    className="hy-btn-primary flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer shadow-xs"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Confirm & Restore' : 'تأیید و بارگذاری مجدد'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Excel Export */}
          <div className="hy-card p-4 rounded-xl flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-xs sm:text-sm font-bold text-[var(--hy-text)]">
                {isEn ? 'Excel Report Export' : 'خروجی اکسل اطلاعات خانه'}
              </h3>
              <p className="text-[11px] text-[var(--hy-text-muted)]">
                {isEn
                  ? 'Export transactions, bills, shopping, inventory, tasks, and assets in one workbook'
                  : 'گزارش چندبرگه از تراکنش‌ها، قبوض، لیست خرید، انبارک‌ها، وظایف و اموال'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportExcel}
              className="hy-btn-success w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer shadow-xs transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{isEn ? 'Export Excel (.xlsx)' : 'دانلود فایل اکسل (.xlsx)'}</span>
            </button>
          </div>

          {/* Updates & Sync */}
          <div className="hy-card p-4 rounded-xl flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-[var(--hy-text)]">
                  {isEn ? 'Updates & Cloud Sync' : 'بروزرسانی و همگام‌سازی'}
                </h3>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded hy-btn-soft tabular-nums">
                  {isEn ? 'v2.0' : `نسخه ${toPersianDigits('2.0')}`}
                </span>
              </div>
              <p className="text-[11px] text-[var(--hy-text-muted)]">
                {updateCheckStatus === 'latest'
                  ? isEn
                    ? 'You are using the latest version.'
                    : 'برنامه روی آخرین نسخه است.'
                  : updateCheckStatus === 'ready'
                    ? isEn
                      ? 'Update ready! Reload to apply.'
                      : 'نسخه جدید آماده است؛ صفحه را بارگذاری کنید.'
                    : isEn
                      ? 'Check app version or inspect offline sync queue.'
                      : 'بررسی نسخه وب‌اپ و مشاهده صف همگام‌سازی ابری'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCheckUpdates}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] text-[var(--hy-text)] cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${updateCheckStatus === 'checking' ? 'animate-spin' : ''}`}
                />
                <span>
                  {updateCheckStatus === 'checking'
                    ? isEn
                      ? 'Checking...'
                      : 'در حال بررسی...'
                    : isEn
                      ? 'Check Updates'
                      : 'بررسی بروزرسانی'}
                </span>
              </button>

              {updateCheckStatus === 'ready' && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="hy-btn-primary px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                >
                  {isEn ? 'Reload' : 'اعمال نسخه'}
                </button>
              )}

              <button
                type="button"
                onClick={onOpenSyncModal}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] text-[var(--hy-text)] cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                <span>{isEn ? 'Sync Status' : 'وضعیت همگام‌سازی'}</span>
              </button>
            </div>
          </div>

          {/* Danger Zone: Clear All Data (Admin/Owner Only) */}
          {isAdminOrOwner && (
            <div className="md:col-span-2 hy-alert-danger p-4 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[var(--hy-danger-soft)] border border-[var(--hy-danger-border)] text-[var(--hy-danger-text)] flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--hy-text)]">
                    {isEn ? 'Reset & Clear All App Data' : 'پاک‌سازی کامل تمامی داده‌های برنامه'}
                  </div>
                  <div className="text-[11px] text-[var(--hy-text-muted)] mt-0.5 leading-relaxed">
                    {isEn
                      ? 'Deletes all transactions, tasks, shopping, inventory, and assets to start fresh.'
                      : 'تمام تراکنش‌ها، وظایف، لیست خرید، انبارک‌ها و اموال حذف و پنل خام می‌شود.'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenResetConfirm}
                className="hy-btn-danger flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[11px] font-bold cursor-pointer shrink-0 shadow-xs whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Clear All Data' : 'پاک کردن تمام دیتاها'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: APP TUTORIAL & MOTION GUIDE */}
      {activeTab === 'tutorial' && (
        <section className="hy-card p-4 rounded-xl space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-[var(--hy-border)]">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[var(--hy-primary-soft)] text-[var(--hy-primary)] flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-[var(--hy-text)]">
                  {isEn ? 'Interactive Motion Tour' : 'آموزش و راهنمای موشن بخش‌های برنامه'}
                </h3>
                <p className="text-[11px] text-[var(--hy-text-muted)]">
                  {isEn
                    ? 'Replay the interactive walkthrough for all sections anytime'
                    : 'مشاهده مجدد راهنمای هر بخش یا اجرای کامل آموزش'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-[11px] font-medium text-[var(--hy-text)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={!onboardingDismissed}
                  onChange={(e) => onToggleOnboardingDismissed(!e.target.checked)}
                  className="w-3.5 h-3.5 rounded accent-[var(--hy-primary)] cursor-pointer"
                />
                <span>
                  {isEn ? 'Show on login' : 'نمایش هنگام ورود'}
                </span>
              </label>

              <button
                type="button"
                onClick={() => onOpenTutorial(0)}
                className="hy-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>{isEn ? 'Start Full Tour' : 'شروع آموزش کامل'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {ONBOARDING_SECTIONS.map((sec, idx) => {
              const SecIcon = sec.icon;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => onOpenTutorial(idx)}
                  className="p-2.5 rounded-lg border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] hover:border-[var(--hy-primary-soft-border)] transition-colors text-start flex items-center gap-2 cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-md bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] text-[var(--hy-primary)] flex items-center justify-center shrink-0">
                    <SecIcon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono text-[var(--hy-text-muted)] tabular-nums">
                      {isEn
                        ? `#${String(idx + 1).padStart(2, '0')}`
                        : `بخش ${toPersianDigits(String(idx + 1).padStart(2, '0'))}`}
                    </div>
                    <div className="text-[11px] font-bold text-[var(--hy-text)] truncate">
                      {isEn ? sec.titleEn : sec.titleFa}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
