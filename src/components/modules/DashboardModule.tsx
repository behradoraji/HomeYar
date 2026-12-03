import React from 'react';
import {
  Home,
  Asset,
  MaintenanceIssue,
  FinancialTransaction,
  MonthlyBudget,
  UtilityService,
  TaskItem,
  ReminderItem,
  PeriodicMaintenanceSchedule,
  InstallmentPlan,
  Vehicle,
  DocumentItem,
  CalendarNote,
  NavigationModule,
  NavigationDeepLink,
  AuthSession,
  UserRole,
  AppLanguage,
} from '../../types';
import { DashboardCalendar } from './DashboardCalendar';
import { computeVehicleAndDocumentAlerts } from '../../services/storageService';
import {
  formatCurrency,
  toPersianDigits,
} from '../../utils/formatters';
import { canUserCompleteTask } from '../../utils/notifications';
import {
  buildExpenseForecastWithSMA,
  computeMonthlyInstallmentSummary,
} from '../../utils/expenseForecast';
import { getTodayPersian, parsePersianDate } from '../../utils/persianDate';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Wrench,
  Receipt,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Plus,
  ArrowLeft,
  Sparkles,
  Clock,
  Building,
  Edit2,
  UserCheck,
  Lock,
  TrendingUp,
  BarChart3,
  Wallet,
  Car,
  FileWarning,
} from 'lucide-react';

interface DashboardModuleProps {
  currentHome: Home;
  assets: Asset[];
  maintenanceIssues: MaintenanceIssue[];
  transactions: FinancialTransaction[];
  budget?: MonthlyBudget;
  utilities: UtilityService[];
  tasks: TaskItem[];
  reminders: ReminderItem[];
  schedules?: PeriodicMaintenanceSchedule[];
  installments?: InstallmentPlan[];
  vehicles?: Vehicle[];
  documents?: DocumentItem[];
  calendarNotes?: CalendarNote[];
  authSession?: AuthSession | null;
  currentMemberId?: string;
  currentMemberAvatar?: string;
  currentUserRole?: UserRole;
  language?: AppLanguage;
  onNavigate: (
    module: NavigationModule,
    target?: Omit<NavigationDeepLink, 'module' | 'token'>
  ) => void;
  onToggleTask: (taskId: string) => void;
  onToggleUtility: (utilityId: string) => void;
  onAddCalendarNote?: (note: {
    date: string;
    eventId?: string;
    eventTitle?: string;
    note: string;
  }) => void;
  onDeleteCalendarNote?: (noteId: string) => void;
  onOpenAddModal: (type: 'asset' | 'maintenance' | 'transaction' | 'shopping') => void;
  onEditHome?: (home: Home) => void;
  onApplySuggestedBudget?: (suggestedAmount: number, nextMonthLabel: string) => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  currentHome,
  assets,
  maintenanceIssues,
  transactions,
  budget,
  utilities,
  tasks,
  reminders,
  schedules = [],
  installments = [],
  vehicles = [],
  documents = [],
  calendarNotes = [],
  authSession,
  currentMemberId,
  currentMemberAvatar,
  currentUserRole,
  language = 'fa',
  onNavigate,
  onToggleTask,
  onToggleUtility,
  onAddCalendarNote,
  onDeleteCalendarNote,
  onOpenAddModal,
  onEditHome,
  onApplySuggestedBudget,
}) => {
  const effectiveRole = currentUserRole || currentHome.userRole;
  const isAdminOrOwner = effectiveRole === 'owner' || effectiveRole === 'admin';
  const isEn = language === 'en';
  const activeUserName = authSession?.name || currentHome.ownerName || 'کاربر خانه‌یار';
  const fallbackAvatarUrl = '/src/assets/images/homeyar_user_avatar_1794470077347.jpg';
  const resolvedAvatar = currentMemberAvatar || fallbackAvatarUrl;
  const isEmojiAvatar =
    Boolean(resolvedAvatar) &&
    !resolvedAvatar.startsWith('http') &&
    !resolvedAvatar.startsWith('/src') &&
    !resolvedAvatar.startsWith('data:');

  // Calculations
  const todayJalali = getTodayPersian();
  const recordedExpensesTotal = transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const currentMonthRecordedExpenses = transactions
    .filter((t) => {
      if (t.type !== 'expense') return false;
      const p = parsePersianDate(t.date);
      return p.year === todayJalali.year && p.month === todayJalali.month;
    })
    .reduce((sum, t) => sum + t.amount, 0);

  const installmentSummary = computeMonthlyInstallmentSummary(installments);
  const currentMonthExpenses =
    currentMonthRecordedExpenses + installmentSummary.pendingMonthlyCommitment;

  const totalIncomes = transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const remainingPettyCash = totalIncomes - recordedExpensesTotal;

  const budgetLimit = budget?.totalAllocated || 0;
  const budgetPercentage =
    budgetLimit > 0 ? Math.min(100, Math.round((currentMonthExpenses / budgetLimit) * 100)) : 0;

  const pendingTasks = tasks.filter((t) => !t.isCompleted);
  const myPendingTasks = pendingTasks.filter((t) =>
    canUserCompleteTask(t, {
      memberId: currentMemberId,
      userName: activeUserName,
    })
  );
  const unpaidBills = utilities.filter((u) => u.paymentStatus !== 'paid');
  const unpaidBillsTotal = unpaidBills.reduce((sum, u) => sum + u.billAmount, 0);
  const activeRepairs = maintenanceIssues.filter(
    (m) => m.status !== 'completed' && m.status !== 'cancelled'
  );

  const smaForecast = buildExpenseForecastWithSMA(transactions, 3, language);
  const autoAlerts = React.useMemo(
    () => computeVehicleAndDocumentAlerts(currentHome.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentHome.id, vehicles, documents]
  );

  const CATEGORY_NAMES: Record<string, string> = {
    utilities: isEn ? 'Utilities & Bills' : 'قبوض و انشعابات',
    building_charge: isEn ? 'Building Charge' : 'شارژ ساختمان',
    maintenance: isEn ? 'Repairs & Maintenance' : 'تعمیرات و نگهداری',
    groceries: isEn ? 'Groceries' : 'مواد غذایی و خواربار',
    household_goods: isEn ? 'Household Goods' : 'لوازم و ابزار منزل',
    internet_comms: isEn ? 'Internet & Comms' : 'اینترنت و ارتباطات',
    taxes_insurance: isEn ? 'Taxes & Insurance' : 'بیمه و عوارض',
    petty_cash_deposit: isEn ? 'Petty Cash' : 'تنخواه',
    other: isEn ? 'Other Expenses' : 'سایر مخارج',
  };

  const getRoleLabel = (role?: UserRole) => {
    switch (role) {
      case 'owner':
        return 'مالک اصلی';
      case 'admin':
        return 'مدیر خانواده';
      case 'member':
        return 'عضو خانواده';
      default:
        return 'مهمان';
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Expressive Lifestyle Hero Card: Property Showcase + Synced User Avatar */}
      <div className="hy-card relative rounded-3xl overflow-hidden">
        <div className="relative h-52 sm:h-60 w-full overflow-hidden">
          <img
            src={currentHome.image || '/src/assets/images/homeyar_hero_home_1794470075027.jpg'}
            alt={currentHome.name}
            className="w-full h-full object-cover transition-transform duration-500 hover:scale-[1.015]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15" />

          {/* Active User Badge synced with Family Avatar */}
          <div
            className="absolute top-4 right-4 flex items-center gap-2.5 bg-black/55 backdrop-blur-md pl-3.5 pr-1.5 py-1.5 rounded-2xl border border-white/25 shadow-sm"
            style={{ color: '#FFFFFF' }}
          >
            {isEmojiAvatar ? (
              <div
                className="w-8 h-8 rounded-xl text-base flex items-center justify-center shrink-0"
                style={{ backgroundColor: '#FFFFFF' }}
              >
                {resolvedAvatar}
              </div>
            ) : (
              <img
                src={resolvedAvatar}
                alt={activeUserName}
                className="w-8 h-8 rounded-xl object-cover border border-white/40 shrink-0"
              />
            )}
            <div className="text-[11px] leading-tight">
              <div className="font-bold truncate max-w-[140px]" style={{ color: '#FFFFFF' }}>
                {activeUserName}
              </div>
              <div className="text-[10px]" style={{ color: 'rgba(255, 255, 255, 0.82)' }}>
                {getRoleLabel(effectiveRole)}
              </div>
            </div>
          </div>

          <div
            className="absolute bottom-5 right-5 left-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3"
            style={{ color: '#FFFFFF' }}
          >
            <div className="space-y-1">
              <div
                className="flex items-center gap-2 text-xs font-medium"
                style={{ color: 'rgba(255, 255, 255, 0.90)' }}
              >
                <Building className="w-3.5 h-3.5" />
                <span>اقامتگاه انتخابی شما</span>
                <span aria-hidden="true">·</span>
                <span>نقش: {getRoleLabel(effectiveRole)}</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight" style={{ color: '#FFFFFF' }}>
                {currentHome.name}
              </h1>
              <p className="text-xs max-w-xl truncate" style={{ color: 'rgba(255, 255, 255, 0.84)' }}>
                {currentHome.address || 'آدرس ملک هنوز ثبت نشده است'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-medium shrink-0">
              <div
                className="bg-black/50 backdrop-blur-md border border-white/20 px-3 py-1.5 rounded-xl tabular-nums"
                style={{ color: '#FFFFFF' }}
              >
                <span>{toPersianDigits(currentHome.areaSqm, language)} مترمربع</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>{toPersianDigits(assets.length, language)} قلم وسیله</span>
              </div>
              {isAdminOrOwner && onEditHome && (
                <button
                  type="button"
                  onClick={() => onEditHome(currentHome)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl font-semibold shadow-sm cursor-pointer transition-opacity hover:opacity-90"
                  style={{ backgroundColor: '#FFFFFF', color: '#141A29' }}
                >
                  <Edit2 className="w-3.5 h-3.5" style={{ color: '#374151' }} />
                  <span>ویرایش مشخصات ملک</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Quick Action Strip */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-1 text-xs">
        <button
          type="button"
          onClick={() => onOpenAddModal('maintenance')}
          className="hy-btn-primary flex items-center gap-1.5 px-4 py-2.5 font-semibold rounded-xl transition-colors cursor-pointer shrink-0 shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>ثبت خرابی یا تعمیرات</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenAddModal('transaction')}
          className="hy-card flex items-center gap-1.5 px-3.5 py-2.5 font-semibold text-[var(--hy-text)] rounded-xl hover:border-[var(--hy-primary)] transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
          <span>ثبت هزینه خانگی</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenAddModal('shopping')}
          className="hy-card flex items-center gap-1.5 px-3.5 py-2.5 font-semibold text-[var(--hy-text)] rounded-xl hover:border-[var(--hy-primary)] transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
          <span>افزودن به خرید</span>
        </button>

        {isAdminOrOwner && (
          <button
            type="button"
            onClick={() => onOpenAddModal('asset')}
            className="hy-card flex items-center gap-1.5 px-3.5 py-2.5 font-semibold text-[var(--hy-text)] rounded-xl hover:border-[var(--hy-primary)] transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
            <span>افزودن وسیله نو</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigate('assistant')}
          className="hy-btn-soft flex items-center gap-1.5 px-3.5 py-2.5 font-semibold border border-[var(--hy-primary-soft-border)] rounded-xl transition-colors cursor-pointer shrink-0 mr-auto"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>دستیار هوشمند خانه‌یار</span>
        </button>
      </div>

      {/* 2.5 Automatic Vehicle Mileage, Insurance & Document Expiry Alerts Strip */}
      {autoAlerts.length > 0 && (
        <div className="hy-card p-3.5 sm:p-4 rounded-2xl border-rose-200 bg-rose-50/50 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                هشدارهای خودکار خودرو و اعتبار مدارک ({toPersianDigits(autoAlerts.length)} مورد)
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="text-[11px] font-semibold text-rose-700 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>مدیریت همه یادآورها</span>
              <ArrowLeft className="w-3 h-3" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {autoAlerts.slice(0, 6).map((alert) => {
              const isOverdue = alert.severity === 'overdue';
              const isUrgent = alert.severity === 'urgent';
              return (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() =>
                    onNavigate(alert.targetModule, {
                      itemId: alert.targetItemId,
                      itemTitle: alert.title,
                    })
                  }
                  className={`text-right p-2.5 rounded-xl border transition-all flex items-start justify-between gap-2.5 cursor-pointer hover:opacity-95 ${
                    isOverdue
                      ? 'bg-rose-100/70 border-rose-300 text-rose-900'
                      : isUrgent
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-[var(--hy-surface)] border-[var(--hy-border)] text-[var(--hy-text)]'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {alert.targetModule === 'vehicles' ? (
                      <Car className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    ) : (
                      <FileWarning className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold truncate">{alert.title}</div>
                      <div className="text-[10px] opacity-85 line-clamp-1 mt-0.5">
                        {alert.subtitle}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                      isOverdue
                        ? 'bg-rose-700 text-[#FFFFFF]'
                        : isUrgent
                          ? 'bg-amber-700 text-[#FFFFFF]'
                          : 'bg-[var(--hy-primary-soft)] text-[var(--hy-primary)]'
                    }`}
                  >
                    {isOverdue ? 'منقضی' : isUrgent ? 'فوری' : 'نزدیک'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. High-Level Bento KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="hy-card p-4 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>مخارج و تعهدات این ماه</span>
            <Receipt className="w-4 h-4 text-[var(--hy-primary)]" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {formatCurrency(currentMonthExpenses)}
          </div>
          {installmentSummary.totalMonthlyCommitment > 0 && (
            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[var(--hy-border)] tabular-nums">
              <button
                type="button"
                onClick={() => onNavigate('installments')}
                className="text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] font-medium cursor-pointer"
              >
                اقساط ماهانه ({toPersianDigits(installmentSummary.activeCount)}):
              </button>
              <span className="font-bold text-rose-700">
                {formatCurrency(installmentSummary.totalMonthlyCommitment)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-[var(--hy-border)] tabular-nums">
            <span className="text-[var(--hy-text-muted)] font-medium">باقی‌مانده تنخواه:</span>
            <span
              className={`font-bold ${
                remainingPettyCash >= 0 ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {formatCurrency(remainingPettyCash)}
            </span>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--hy-text-subtle)] tabular-nums">
              <span>
                بودجه: {budgetLimit > 0 ? formatCurrency(budgetLimit) : 'تعیین نشده'}
              </span>
              <span>{toPersianDigits(budgetPercentage)}٪</span>
            </div>
            <div className="w-full bg-[var(--hy-surface-muted)] rounded-full h-1.5 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${budgetPercentage}%`,
                  backgroundColor: budgetPercentage > 90 ? '#e11d48' : 'var(--hy-primary)',
                }}
              />
            </div>
          </div>
        </div>

        <div className="hy-card p-4 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>قبوض در انتظار پرداخت</span>
            <Zap className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {formatCurrency(unpaidBillsTotal)}
          </div>
          <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center justify-between">
            <span className="tabular-nums">{toPersianDigits(unpaidBills.length)} قبض منتظر تسویه</span>
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className="text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>مشاهده</span>
              <ArrowLeft className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="hy-card p-4 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>تعمیرات و نگهداری جاری</span>
            <Wrench className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {toPersianDigits(activeRepairs.length)} مورد فعال
          </div>
          <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center justify-between">
            <span>هماهنگی سرویس‌کار</span>
            <button
              type="button"
              onClick={() => onNavigate('maintenance')}
              className="text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>پیگیری</span>
              <ArrowLeft className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="hy-card p-4 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>وظایف باز خانواده</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {toPersianDigits(pendingTasks.length)} وظیفه معوقه
          </div>
          <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center justify-between">
            <span className="tabular-nums">وظایف من: {toPersianDigits(myPendingTasks.length)} مورد</span>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>مدیریت</span>
              <ArrowLeft className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* 3.1 Next-Month Expense Forecast Chart & Simple Moving Average (SMA) Budgeting */}
      <section className="hy-card p-5 rounded-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--hy-border)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl hy-btn-soft border border-[var(--hy-primary-soft-border)] flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-[var(--hy-text)] text-sm">
                {isEn
                  ? `Next-Month Expense Forecast (${smaForecast.nextMonthLabel})`
                  : `نمودار پیش‌بینی مخارج ماه آینده (${smaForecast.nextMonthLabel})`}
              </h3>
              <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
                {smaForecast.monthsWithData > 0
                  ? isEn
                    ? `Simple Moving Average (SMA-${smaForecast.smaWindow}) over ${smaForecast.monthsWithData} recorded month(s)`
                    : `برآورد هوشمند و پیشنهاد بودجه با الگوریتم میانگین متحرک ساده (${toPersianDigits(smaForecast.smaWindow, language)} ماهه)`
                  : isEn
                    ? 'Simple Moving Average budget recommendation based on your spending history'
                    : 'پیشنهاد سقف بودجه ماهانه بر اساس الگوریتم میانگین متحرک ساده تراکنش‌های گذشته'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isAdminOrOwner &&
              smaForecast.suggestedBudget > 0 &&
              onApplySuggestedBudget && (
                <button
                  type="button"
                  onClick={() =>
                    onApplySuggestedBudget(smaForecast.suggestedBudget, smaForecast.nextMonthLabel)
                  }
                  className="hy-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>
                    {isEn ? 'Apply Suggested Budget' : 'اعمال بودجه پیشنهادی'}
                  </span>
                </button>
              )}
            <button
              type="button"
              onClick={() => onNavigate('forecast')}
              className="hy-btn-soft inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--hy-primary-soft-border)] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{isEn ? 'Full Forecast Page' : 'صفحه کامل پیش‌بینی هزینه‌ها'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="text-xs text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{isEn ? 'Open Finance' : 'مدیریت مالی'}</span>
              <ArrowLeft className={`w-3.5 h-3.5 ${isEn ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        {smaForecast.series.length === 0 ? (
          <div className="py-7 px-4 text-center rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2.5">
            <TrendingUp className="w-7 h-7 mx-auto text-[var(--hy-primary)]" />
            <div className="text-xs font-bold text-[var(--hy-text)]">
              {isEn
                ? 'No expense history recorded yet'
                : 'هنوز تراکنش هزینه‌ای برای ترسیم نمودار میانگین متحرک ثبت نشده است'}
            </div>
            <p className="text-[11px] text-[var(--hy-text-muted)] max-w-md mx-auto leading-relaxed">
              {isEn
                ? 'Once you log household expenses, this chart tracks monthly trends and suggests next month’s budget automatically.'
                : 'با ثبت اولین هزینه‌های خانه در بخش امور مالی یا خرید، نمودار روند ماهانه و مبلغ بودجه پیشنهادی ماه بعد اینجا نمایش داده می‌شود.'}
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onOpenAddModal('transaction')}
                className="hy-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Log First Expense' : 'ثبت اولین هزینه'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            {/* Forecast & Moving Average Chart */}
            <div className="lg:col-span-7 h-56 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={smaForecast.series}
                  barSize={18}
                  margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--hy-border)" vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 10, fill: 'var(--hy-text-muted)', fontFamily: 'Vazirmatn, sans-serif' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) =>
                      v >= 1000000
                        ? `${toPersianDigits((v / 1000000).toFixed(1), language)}م`
                        : toPersianDigits(Math.round(v / 1000), language)
                    }
                    tick={{ fontSize: 10, fill: 'var(--hy-text-subtle)', fontFamily: 'Vazirmatn, sans-serif' }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatCurrency(Number(value) || 0, language),
                      String(name),
                    ]}
                    contentStyle={{
                      direction: isEn ? 'ltr' : 'rtl',
                      fontFamily: 'Vazirmatn, sans-serif',
                      fontSize: '11px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--hy-surface-elevated)',
                      border: '1px solid var(--hy-border-strong)',
                      color: 'var(--hy-text)',
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '10px', fontFamily: 'Vazirmatn, sans-serif' }}
                  />
                  {budgetLimit > 0 && (
                    <ReferenceLine
                      y={budgetLimit}
                      stroke="#dc2626"
                      strokeDasharray="4 4"
                      label={{
                        value: isEn ? 'Current Budget' : 'بودجه فعلی',
                        position: 'insideTopRight',
                        fill: '#dc2626',
                        fontSize: 10,
                      }}
                    />
                  )}
                  <Bar
                    dataKey="actualExpense"
                    name={isEn ? 'Actual Expense' : 'هزینه واقعی ماه'}
                    fill="var(--hy-primary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="forecastExpense"
                    name={isEn ? 'Next Month Forecast (SMA)' : 'پیش‌بینی ماه آینده (SMA)'}
                    fill="var(--hy-secondary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="movingAverage"
                    name={isEn ? `SMA (${smaForecast.smaWindow}-mo)` : `خط میانگین متحرک (${toPersianDigits(smaForecast.smaWindow, language)} ماهه)`}
                    stroke="#D4821C"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#D4821C', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Clean Hairline-Divided Suggested Budgeting Metrics */}
            <div className="lg:col-span-5 divide-y divide-[var(--hy-border)] border-t lg:border-t-0 lg:border-r border-[var(--hy-border)] lg:pr-5">
              <div className="pb-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] text-[var(--hy-text-muted)]">
                    {isEn ? 'SMA Predicted Spend' : `برآورد مخارج ${smaForecast.nextMonthLabel}`}
                  </div>
                  <div className="text-base font-extrabold text-[var(--hy-text)] tabular-nums mt-0.5">
                    {formatCurrency(smaForecast.nextMonthForecast, language)}
                  </div>
                </div>
                {smaForecast.monthsWithData >= 2 && (
                  <div className="text-left text-[11px] tabular-nums">
                    <span className="text-[var(--hy-text-muted)] block">
                      {isEn ? 'vs prior month' : 'نسبت به ماه قبل'}
                    </span>
                    <span
                      className={`font-bold ${
                        smaForecast.trendDeltaPercent > 5
                          ? 'text-rose-600'
                          : smaForecast.trendDeltaPercent < -5
                            ? 'text-emerald-700'
                            : 'text-[var(--hy-text)]'
                      }`}
                    >
                      {smaForecast.trendDeltaPercent > 0 ? '+' : ''}
                      {toPersianDigits(smaForecast.trendDeltaPercent, language)}٪
                    </span>
                  </div>
                )}
              </div>

              <div className="py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-[var(--hy-primary)]">
                    {isEn ? 'Suggested Monthly Budget (SMA)' : 'بودجه پیشنهادی ماه آینده'}
                  </div>
                  <div className="text-lg font-black text-[var(--hy-primary)] tabular-nums mt-0.5">
                    {formatCurrency(smaForecast.suggestedBudget, language)}
                  </div>
                </div>
                <div className="text-left text-[11px] tabular-nums">
                  <span className="text-[var(--hy-text-muted)] block">
                    {isEn ? 'Current Budget' : 'بودجه فعلی'}
                  </span>
                  <span className="font-semibold text-[var(--hy-text)]">
                    {budgetLimit > 0
                      ? formatCurrency(budgetLimit, language)
                      : isEn
                        ? 'Not set'
                        : 'تعیین نشده'}
                  </span>
                </div>
              </div>

              {smaForecast.categoryBreakdown.length > 0 && (
                <div className="pt-3 space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--hy-text-muted)]">
                    {isEn
                      ? 'Top SMA Category Allocations:'
                      : 'سهم پیشنهادی سرفصل‌های اصلی:'}
                  </div>
                  {smaForecast.categoryBreakdown.map((item) => (
                    <div
                      key={item.category}
                      className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
                    >
                      <span className="text-[var(--hy-text)] truncate">
                        {CATEGORY_NAMES[item.category] || item.category}
                        <span className="text-[var(--hy-text-subtle)] mx-1">
                          ({toPersianDigits(item.sharePercent, language)}٪)
                        </span>
                      </span>
                      <span className="font-bold text-[var(--hy-text)] shrink-0">
                        {formatCurrency(item.averageAmount, language)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 3.2 User-Specific Assigned Tasks Box on Main Page */}
      <div className="hy-card p-5 rounded-2xl border-[var(--hy-primary-soft-border)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--hy-border)]">
          <div className="flex items-center gap-3">
            {isEmojiAvatar ? (
              <div className="w-10 h-10 rounded-xl hy-btn-soft border border-[var(--hy-primary-soft-border)] flex items-center justify-center text-xl shrink-0">
                {resolvedAvatar}
              </div>
            ) : (
              <img
                src={resolvedAvatar}
                alt={activeUserName}
                className="w-10 h-10 rounded-xl object-cover border border-[var(--hy-primary-soft-border)] shrink-0"
              />
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-[var(--hy-text)] text-sm">
                  وظایف محول‌شده به من ({activeUserName})
                </h3>
                <span className="hy-btn-soft px-2 py-0.5 text-[11px] font-bold rounded-lg border border-[var(--hy-primary-soft-border)] tabular-nums">
                  {toPersianDigits(myPendingTasks.length)} مورد فعال
                </span>
              </div>
              <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
                کارهایی که مستقیماً به شما یا همه اعضای خانواده محول شده است
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="text-xs text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
          >
            <span>رفتن به بخش وظایف خانه</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {myPendingTasks.length === 0 ? (
          <div className="py-6 text-center rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-xs text-[var(--hy-text-muted)] flex flex-col items-center gap-1.5">
            <UserCheck className="w-6 h-6 text-emerald-600" />
            <span className="font-semibold text-[var(--hy-text)]">
              همه وظایف شما انجام شده است و کار معوقه‌ای ندارید.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {myPendingTasks.slice(0, 6).map((task) => (
              <div
                key={task.id}
                className="p-3.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                        task.priority === 'high' || task.priority === 'urgent'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-[var(--hy-surface)] text-[var(--hy-text-muted)] border-[var(--hy-border)]'
                      }`}
                    >
                      {task.priority === 'urgent'
                        ? 'فوری'
                        : task.priority === 'high'
                          ? 'ضروری'
                          : 'عادی'}
                    </span>
                    {task.category && (
                      <span className="text-[10px] text-[var(--hy-text-subtle)] truncate">{task.category}</span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-[var(--hy-text)] truncate">{task.title}</div>
                  <div className="text-[11px] text-[var(--hy-text-muted)] tabular-nums">
                    مهلت انجام: {toPersianDigits(task.dueDate)} · مسئول: {task.assignedToMemberName}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleTask(task.id)}
                  className="hy-btn-primary shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>انجام شد</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3.5 Unified Household Calendar View */}
      <DashboardCalendar
        utilities={utilities}
        tasks={tasks}
        schedules={schedules}
        maintenanceIssues={maintenanceIssues}
        installments={installments}
        vehicles={vehicles}
        reminders={reminders}
        calendarNotes={calendarNotes}
        currentMemberId={currentMemberId}
        currentUserName={activeUserName}
        onNavigate={onNavigate}
        onToggleTask={onToggleTask}
        onToggleUtility={onToggleUtility}
        onAddCalendarNote={onAddCalendarNote}
        onDeleteCalendarNote={onDeleteCalendarNote}
      />

      {/* 4. Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Column 1: Active Household Tasks & Bills */}
        <div className="space-y-6">
          <div className="hy-card p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--hy-border)]">
              <div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">سایر وظایف باز خانه</h3>
                <p className="text-xs text-[var(--hy-text-muted)]">هر عضو فقط وظایف محول‌شده به خود را تکمیل می‌کند</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="text-xs text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>همه وظایف</span>
                <ArrowLeft className="w-3 h-3" />
              </button>
            </div>

            {pendingTasks.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--hy-text-subtle)]">
                همه وظایف ثبت‌شده تکمیل و بایگانی شده‌اند.
              </div>
            ) : (
              <div className="divide-y divide-[var(--hy-border)]">
                {pendingTasks.slice(0, 5).map((task) => {
                  const canComplete = canUserCompleteTask(task, {
                    memberId: currentMemberId,
                    userName: activeUserName,
                  });

                  return (
                    <div
                      key={task.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-[var(--hy-text)] font-semibold truncate">
                            {task.title}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                              task.priority === 'high' || task.priority === 'urgent'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] border-[var(--hy-border)]'
                            }`}
                          >
                            {task.priority === 'high' || task.priority === 'urgent' ? 'ضروری' : 'عادی'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--hy-text-subtle)] mt-0.5 truncate">
                          مسئول: {task.assignedToMemberName} · مهلت: {toPersianDigits(task.dueDate)}
                        </div>
                      </div>

                      {canComplete ? (
                        <button
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          className="hy-btn-soft shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--hy-primary-soft-border)] text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>انجام شد</span>
                        </button>
                      ) : (
                        <span
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-subtle)] text-[11px] font-medium"
                          title={`این وظیفه به ${task.assignedToMemberName} محول شده است`}
                        >
                          <Lock className="w-3 h-3" />
                          <span>مسئول: {task.assignedToMemberName}</span>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Upcoming Utility Bills */}
          <div className="hy-card p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--hy-border)]">
              <div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">قبوض خدماتی پیش‌رو</h3>
                <p className="text-xs text-[var(--hy-text-muted)]">شناسه و مهلت پرداخت قبوض</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="text-xs text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>مشاهده همه قبوض</span>
                <ArrowLeft className="w-3 h-3" />
              </button>
            </div>

            {utilities.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--hy-text-subtle)]">
                قبض فعالی ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2.5">
                {utilities.slice(0, 3).map((util) => (
                  <div
                    key={util.id}
                    className="p-3 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg hy-btn-soft flex items-center justify-center font-bold text-xs shrink-0">
                        {util.serviceType === 'electricity'
                          ? 'برق'
                          : util.serviceType === 'water'
                          ? 'آب'
                          : util.serviceType === 'gas'
                          ? 'گاز'
                          : 'خدمت'}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--hy-text)] truncate">{util.title}</div>
                        <div className="text-[11px] text-[var(--hy-text-subtle)] truncate">
                          مهلت: {toPersianDigits(util.dueDate)} · دوره: {toPersianDigits(util.period)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-left font-bold text-[var(--hy-text)] tabular-nums">
                        {formatCurrency(util.billAmount)}
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleUtility(util.id)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors cursor-pointer ${
                          util.paymentStatus === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'hy-btn-primary'
                        }`}
                      >
                        {util.paymentStatus === 'paid' ? 'پرداخت شده ✓' : 'ثبت پرداخت'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Column 2: Reminders & Active Maintenance */}
        <div className="space-y-6">
          <div className="hy-card p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--hy-border)]">
              <div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">یادآورهای مهم و فوری</h3>
                <p className="text-xs text-[var(--hy-text-muted)]">سررسیدها و هشدارهای خانه</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reminders')}
                className="text-xs text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>مشاهده هشدارها</span>
                <ArrowLeft className="w-3 h-3" />
              </button>
            </div>

            {reminders.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--hy-text-subtle)]">
                یادآور معوقه‌ای ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2.5">
                {reminders.slice(0, 3).map((rem) => (
                  <div
                    key={rem.id}
                    className="p-3 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] flex items-start gap-3 text-xs"
                  >
                    <div
                      className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                        rem.urgency === 'urgent'
                          ? 'bg-rose-50 text-rose-600'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4" />
                    </div>
                    <div className="grow min-w-0">
                      <div className="font-semibold text-[var(--hy-text)] truncate">{rem.title}</div>
                      <div className="text-[var(--hy-text-muted)] text-[11px] mt-0.5 line-clamp-2">
                        {rem.description}
                      </div>
                      <div className="text-[10px] text-[var(--hy-text-subtle)] mt-1 flex items-center gap-2">
                        <Clock className="w-3 h-3" />
                        <span>مهلت: {toPersianDigits(rem.dueDate)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="hy-card p-5 rounded-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--hy-border)]">
              <div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">وضعیت تعمیرات و خرابی‌ها</h3>
                <p className="text-xs text-[var(--hy-text-muted)]">تجهیزات در دست سرویس‌کار یا بازدید</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('maintenance')}
                className="text-xs text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>ثبت مشکل جدید</span>
                <ArrowLeft className="w-3 h-3" />
              </button>
            </div>

            {maintenanceIssues.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--hy-text-subtle)]">
                گزارش خرابی یا تعمیری ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-3">
                {maintenanceIssues.slice(0, 2).map((issue) => (
                  <div
                    key={issue.id}
                    className="p-3.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--hy-text)] truncate">{issue.title}</div>
                        <div className="text-[var(--hy-text-muted)] text-[11px] mt-0.5 truncate">
                          دستگاه: {issue.assetName || 'تأسیسات عمومی خانه'}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-md shrink-0 ${
                          issue.status === 'scheduled'
                            ? 'bg-amber-100 text-amber-800'
                            : issue.status === 'in_progress'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {issue.status === 'scheduled'
                          ? 'نوبت‌دهی شده'
                          : issue.status === 'in_progress'
                          ? 'در دست انجام'
                          : 'گزارش شده'}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--hy-text-muted)] line-clamp-2">
                      {issue.description}
                    </p>

                    <div className="pt-2 border-t border-[var(--hy-border)] flex items-center justify-between text-[11px] text-[var(--hy-text-subtle)]">
                      <span>سرویس‌کار: {issue.technicianName || 'در انتظار تعیین'}</span>
                      {issue.cost && (
                        <span className="font-semibold text-[var(--hy-text)] tabular-nums">
                          هزینه تقریبی: {formatCurrency(issue.cost)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
