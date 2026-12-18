import React, { useMemo, useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
  ShoppingItem,
  InventoryItem,
  FamilyMember,
  AppNotification,
  NavigationModule,
  NavigationDeepLink,
  AuthSession,
  UserRole,
  AppLanguage,
} from '../../types';
import { DashboardCalendar } from './DashboardCalendar';
import { EmptyState } from '../common/EmptyState';
import { computeVehicleAndDocumentAlerts } from '../../services/storageService';
import {
  defaultHeroHomeImg,
  defaultUserAvatarImg,
  isImageAvatarValue,
  resolveBundledAssetUrl,
} from '../../utils/defaultAssets';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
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
  Building,
  Edit2,
  UserCheck,
  Lock,
  TrendingUp,
  BarChart3,
  Wallet,
  Car,
  FileWarning,
  ShoppingCart,
  Users,
  Bell,
  CalendarClock,
  Volume2,
  Activity,
  Circle,
  Package,
  Boxes,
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
  shoppingItems?: ShoppingItem[];
  inventoryItems?: InventoryItem[];
  familyMembers?: FamilyMember[];
  notifications?: AppNotification[];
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
  onToggleShopping?: (itemId: string) => void;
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
  shoppingItems = [],
  inventoryItems = [],
  familyMembers = [],
  notifications = [],
  authSession,
  currentMemberId,
  currentMemberAvatar,
  currentUserRole,
  language = 'fa',
  onNavigate,
  onToggleTask,
  onToggleUtility,
  onToggleShopping,
  onAddCalendarNote,
  onDeleteCalendarNote,
  onOpenAddModal,
  onEditHome,
  onApplySuggestedBudget,
}) => {
  const effectiveRole = currentUserRole || currentHome.userRole;
  const isAdminOrOwner = effectiveRole === 'owner' || effectiveRole === 'admin';
  const isEn = language === 'en';
  const activeUserName =
    authSession?.name || currentHome.ownerName || (isEn ? 'HomeYar Member' : 'کاربر خانه‌یار');
  const resolvedAvatar = resolveBundledAssetUrl(currentMemberAvatar) || defaultUserAvatarImg;
  const isEmojiAvatar = Boolean(resolvedAvatar) && !isImageAvatarValue(resolvedAvatar);

  const [taskScope, setTaskScope] = useState<'mine' | 'all'>('mine');
  const prefersReducedMotion = useReducedMotion();
  const [completingTaskIds, setCompletingTaskIds] = useState<Record<string, boolean>>({});
  const [completingShopIds, setCompletingShopIds] = useState<Record<string, boolean>>({});
  const taskTimersRef = useRef<Record<string, number>>({});
  const shopTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const taskTimers = taskTimersRef.current;
    const shopTimers = shopTimersRef.current;
    return () => {
      Object.values(taskTimers).forEach((t) => window.clearTimeout(t));
      Object.values(shopTimers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const handleAnimatedDashboardTaskToggle = (taskId: string) => {
    if (completingTaskIds[taskId]) return;
    if (prefersReducedMotion) {
      onToggleTask(taskId);
      return;
    }
    setCompletingTaskIds((prev) => ({ ...prev, [taskId]: true }));
    taskTimersRef.current[taskId] = window.setTimeout(() => {
      onToggleTask(taskId);
      setCompletingTaskIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
      delete taskTimersRef.current[taskId];
    }, 340);
  };

  const handleAnimatedDashboardShoppingToggle = (itemId: string) => {
    if (!onToggleShopping || completingShopIds[itemId]) return;
    if (prefersReducedMotion) {
      onToggleShopping(itemId);
      return;
    }
    setCompletingShopIds((prev) => ({ ...prev, [itemId]: true }));
    shopTimersRef.current[itemId] = window.setTimeout(() => {
      onToggleShopping(itemId);
      setCompletingShopIds((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
      delete shopTimersRef.current[itemId];
    }, 280);
  };

  // Time-aware greeting
  const currentHour = new Date().getHours();
  const greetingText = useMemo(() => {
    if (isEn) {
      if (currentHour < 12) return 'Good morning';
      if (currentHour < 18) return 'Good afternoon';
      return 'Good evening';
    }
    if (currentHour < 12) return 'صبح بخیر';
    if (currentHour < 17) return 'ظهر بخیر';
    if (currentHour < 21) return 'عصر بخیر';
    return 'شب بخیر';
  }, [currentHour, isEn]);

  // Core calculations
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

  const pendingTasks = useMemo(() => tasks.filter((t) => !t.isCompleted), [tasks]);
  const myPendingTasks = useMemo(
    () =>
      pendingTasks.filter((t) =>
        canUserCompleteTask(t, {
          memberId: currentMemberId,
          userName: activeUserName,
        })
      ),
    [pendingTasks, currentMemberId, activeUserName]
  );
  const displayedTasks =
    taskScope === 'mine' && myPendingTasks.length > 0
      ? myPendingTasks
      : taskScope === 'mine'
        ? []
        : pendingTasks;

  const pendingShopping = useMemo(
    () => shoppingItems.filter((item) => !item.isPurchased),
    [shoppingItems]
  );

  const lowStockInventory = useMemo(
    () => inventoryItems.filter((item) => item.isLowStock || item.quantity <= item.minThreshold),
    [inventoryItems]
  );

  const unpaidBills = useMemo(
    () => utilities.filter((u) => u.paymentStatus !== 'paid'),
    [utilities]
  );
  const unpaidBillsTotal = unpaidBills.reduce((sum, u) => sum + u.billAmount, 0);

  const activeInstallments = useMemo(
    () => installments.filter((inst) => inst.status === 'active'),
    [installments]
  );

  const activeRepairs = useMemo(
    () => maintenanceIssues.filter((m) => m.status !== 'completed' && m.status !== 'cancelled'),
    [maintenanceIssues]
  );

  const smaForecast = buildExpenseForecastWithSMA(transactions, 3, language);
  const autoAlerts = useMemo(
    () => computeVehicleAndDocumentAlerts(currentHome.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentHome.id, vehicles, documents]
  );

  // Smart Assistant Proactive Suggestions derived directly from real household state
  const smartSuggestions = useMemo(() => {
    type SuggestionItem = {
      id: string;
      title: string;
      detail: string;
      actionLabel: string;
      targetModule: NavigationModule;
      tone: 'warning' | 'danger' | 'primary' | 'success';
    };
    const list: SuggestionItem[] = [];

    if (budgetLimit > 0 && budgetPercentage >= 85) {
      list.push({
        id: 'budget_high',
        title: isEn
          ? `Monthly budget is ${budgetPercentage}% used`
          : `${toPersianDigits(budgetPercentage)}٪ از بودجه ماهانه مصرف شده است`,
        detail: isEn
          ? 'Review category spending or review the SMA forecast for next month.'
          : 'پیشنهاد می‌شود هزینه‌های این ماه و نمودار پیش‌بینی را بررسی کنید.',
        actionLabel: isEn ? 'View Forecast' : 'تحلیل مالی',
        targetModule: 'forecast',
        tone: budgetPercentage >= 95 ? 'danger' : 'warning',
      });
    }

    if (unpaidBills.length > 0) {
      list.push({
        id: 'unpaid_bills',
        title: isEn
          ? `${unpaidBills.length} unpaid utility bill(s)`
          : `${toPersianDigits(unpaidBills.length)} قبض پرداخت‌نشده در انتظار است`,
        detail: isEn
          ? `Total payable: ${formatCurrency(unpaidBillsTotal, language)}.`
          : `مجموع مبلغ قابل پرداخت: ${formatCurrency(unpaidBillsTotal, language)}.`,
        actionLabel: isEn ? 'Pay Bills' : 'مدیریت قبوض',
        targetModule: 'services',
        tone: 'warning',
      });
    }

    if (lowStockInventory.length > 0) {
      list.push({
        id: 'low_stock',
        title: isEn
          ? `${lowStockInventory.length} warehouse item(s) running low`
          : `${toPersianDigits(lowStockInventory.length)} قلم موجودی انبارک رو به اتمام است`,
        detail: isEn
          ? `Low items include ${lowStockInventory.slice(0, 2).map((i) => i.title).join(', ')}.`
          : `از جمله: ${lowStockInventory.slice(0, 2).map((i) => i.title).join('، ')}.`,
        actionLabel: isEn ? 'Open Pantry' : 'بررسی انبارک',
        targetModule: 'shopping',
        tone: 'primary',
      });
    }

    if (activeRepairs.length > 0) {
      list.push({
        id: 'repairs_open',
        title: isEn
          ? `${activeRepairs.length} active maintenance ticket(s)`
          : `${toPersianDigits(activeRepairs.length)} درخواست تعمیر باز در خانه`,
        detail: activeRepairs[0].title,
        actionLabel: isEn ? 'Track Repairs' : 'پیگیری تعمیرات',
        targetModule: 'maintenance',
        tone: 'primary',
      });
    }

    if (list.length === 0) {
      list.push({
        id: 'all_clear',
        title: isEn
          ? 'Your household operations look balanced'
          : 'وضعیت خانه متعادل و منظم است',
        detail: isEn
          ? 'Ask the Smart Assistant to log receipts, schedule chores, or review monthly spending.'
          : 'می‌توانید ثبت هزینه، اسکن قبض یا برنامه‌ریزی کارهای خانواده را به دستیار بسپارید.',
        actionLabel: isEn ? 'Ask Assistant' : 'گفتگو با دستیار',
        targetModule: 'assistant',
        tone: 'success',
      });
    }

    return list.slice(0, 4);
  }, [
    budgetLimit,
    budgetPercentage,
    unpaidBills.length,
    unpaidBillsTotal,
    lowStockInventory,
    activeRepairs,
    isEn,
    language,
  ]);

  // Recent Activity unified timeline
  const recentActivityItems = useMemo(() => {
    type ActivityEntry = {
      id: string;
      kind: 'notification' | 'transaction' | 'maintenance';
      title: string;
      subtitle: string;
      meta: string;
      targetModule: NavigationModule;
      sortRank: number;
    };

    const entries: ActivityEntry[] = [];

    notifications.slice(0, 4).forEach((n, idx) => {
      entries.push({
        id: `notif_${n.id}`,
        kind: 'notification',
        title: n.title,
        subtitle: n.message,
        meta: n.targetMemberName || (isEn ? 'Alert' : 'اعلان'),
        targetModule: n.targetModule || 'reminders',
        sortRank: idx,
      });
    });

    transactions.slice(0, 4).forEach((tx, idx) => {
      entries.push({
        id: `tx_${tx.id}`,
        kind: 'transaction',
        title: tx.title,
        subtitle: `${tx.type === 'income' ? '+' : '-'}${formatCurrency(tx.amount, language)} · ${tx.paidByMemberName || activeUserName}`,
        meta: toPersianDigits(tx.date, language),
        targetModule: 'finance',
        sortRank: idx + 0.3,
      });
    });

    maintenanceIssues.slice(0, 3).forEach((issue, idx) => {
      entries.push({
        id: `maint_${issue.id}`,
        kind: 'maintenance',
        title: issue.title,
        subtitle: `${issue.assetName || (isEn ? 'Home Facility' : 'تأسیسات خانه')} · ${
          issue.status === 'completed'
            ? isEn
              ? 'Completed'
              : 'تکمیل‌شده'
            : issue.status === 'in_progress'
              ? isEn
                ? 'In Progress'
                : 'در دست انجام'
              : isEn
                ? 'Reported'
                : 'گزارش‌شده'
        }`,
        meta: toPersianDigits(issue.reportedDate, language),
        targetModule: 'maintenance',
        sortRank: idx + 0.6,
      });
    });

    return entries.sort((a, b) => a.sortRank - b.sortRank).slice(0, 6);
  }, [notifications, transactions, maintenanceIssues, activeUserName, isEn, language]);

  // Family member activity summary
  const memberActivityList = useMemo(() => {
    return familyMembers.slice(0, 5).map((member) => {
      const openTaskCount = pendingTasks.filter(
        (t) =>
          t.assignedToMemberId === member.id ||
          t.assignedToMemberName === member.name
      ).length;
      const openShopCount = pendingShopping.filter(
        (s) =>
          s.assignedMemberId === member.id ||
          s.assignedMemberName === member.name
      ).length;
      return {
        member,
        openTaskCount,
        openShopCount,
      };
    });
  }, [familyMembers, pendingTasks, pendingShopping]);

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
        return isEn ? 'Owner' : 'مالک اصلی';
      case 'admin':
        return isEn ? 'Manager' : 'مدیر خانواده';
      case 'member':
        return isEn ? 'Member' : 'عضو خانواده';
      default:
        return isEn ? 'Guest' : 'مهمان';
    }
  };

  const ArrowIcon = (
    <ArrowLeft className={`w-3.5 h-3.5 shrink-0 ${isEn ? 'rotate-180' : ''}`} />
  );

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Architectural Greeting & Residence Status Header */}
      <section className="hy-card overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left / Start: Greeting, User Context & Quick Actions */}
          <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                {isEmojiAvatar ? (
                  <div className="w-12 h-12 rounded-2xl bg-[var(--hy-primary-soft)] border border-[var(--hy-border-strong)] text-2xl flex items-center justify-center shrink-0">
                    {resolvedAvatar}
                  </div>
                ) : (
                  <img
                    src={resolvedAvatar}
                    alt={activeUserName}
                    className="w-12 h-12 rounded-2xl object-cover border border-[var(--hy-border-strong)] shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--hy-text-muted)] tabular-nums">
                    {isEn ? `Today · ${todayJalali.str}` : `امروز · ${toPersianDigits(todayJalali.str)}`}
                  </div>
                  <h1 className="text-lg sm:text-xl font-extrabold text-[var(--hy-text)] tracking-tight truncate mt-0.5">
                    {greetingText}، {activeUserName}
                  </h1>
                  <div className="text-[11px] text-[var(--hy-text-subtle)] flex items-center gap-1.5 mt-0.5">
                    <span>{getRoleLabel(effectiveRole)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{currentHome.name}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('assistant')}
                className="hy-btn-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isEn ? 'Smart Assistant' : 'دستیار هوشمند'}</span>
              </button>
            </div>

            {/* Residence Summary Strip + Primary Quick Actions */}
            <div className="pt-4 border-t border-[var(--hy-border)] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {effectiveRole !== 'guest' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenAddModal('transaction')}
                      className="hy-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Add Expense' : 'ثبت هزینه'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAddModal('shopping')}
                      className="hy-btn-neutral inline-flex items-center gap-1.5 px-3 py-2 font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                      <span>{isEn ? 'Add Shopping' : 'افزودن خرید'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAddModal('maintenance')}
                      className="hy-btn-neutral inline-flex items-center gap-1.5 px-3 py-2 font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                      <span>{isEn ? 'Report Repair' : 'ثبت تعمیر'}</span>
                    </button>
                  </>
                )}
                {isAdminOrOwner && (
                  <button
                    type="button"
                    onClick={() => onOpenAddModal('asset')}
                    className="hy-btn-neutral inline-flex items-center gap-1.5 px-3 py-2 font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                    <span>{isEn ? 'Add Asset' : 'ثبت وسیله'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right / End: Residence Architectural Showcase Card */}
          <div className="lg:col-span-5 relative min-h-[12.5rem] overflow-hidden border-t lg:border-t-0 lg:border-s border-[var(--hy-border)] flex flex-col justify-between p-5">
            <img
              src={resolveBundledAssetUrl(currentHome.image) || defaultHeroHomeImg}
              alt={currentHome.name}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/45 to-black/20" />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 bg-black/50 backdrop-blur-md border border-white/15 px-2.5 py-1 rounded-lg text-[11px] font-medium text-white">
                <Building className="w-3.5 h-3.5" />
                <span>{isEn ? 'Active Residence' : 'اقامتگاه فعال'}</span>
                {currentHome.city && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{currentHome.city}</span>
                  </>
                )}
              </span>

              {isAdminOrOwner && onEditHome && (
                <button
                  type="button"
                  onClick={() => onEditHome(currentHome)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-semibold bg-white/90 text-slate-900 hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>{isEn ? 'Edit' : 'ویرایش ملک'}</span>
                </button>
              )}
            </div>

            <div className="relative z-10 pt-8 space-y-1 text-white">
              <div className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                {currentHome.name}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/80">
                <span className="truncate max-w-[240px]">
                  {currentHome.address ||
                    (isEn ? 'Property address not set' : 'آدرس دقیق ملک ثبت نشده است')}
                </span>
                <span className="tabular-nums font-medium shrink-0">
                  {toPersianDigits(currentHome.areaSqm, language)} {isEn ? 'sqm' : 'متر'} ·{' '}
                  {toPersianDigits(assets.length, language)} {isEn ? 'assets' : 'وسیله'} ·{' '}
                  {toPersianDigits(familyMembers.length, language)} {isEn ? 'members' : 'عضو'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Critical Vehicle Mileage & Document Expiry Alerts */}
      {autoAlerts.length > 0 && (
        <section className="hy-alert-danger p-4 rounded-2xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {isEn
                  ? `Vehicle & Document Expiry Alerts (${autoAlerts.length})`
                  : `هشدارهای خودکار خودرو و اعتبار مدارک (${toPersianDigits(autoAlerts.length)} مورد)`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="text-[11px] font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{isEn ? 'All Reminders' : 'مدیریت یادآورها'}</span>
              {ArrowIcon}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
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
                  className="hy-hover-item text-start p-2.5 rounded-xl bg-[var(--hy-surface)] border border-[var(--hy-border)] flex items-start justify-between gap-2.5 cursor-pointer"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {alert.targetModule === 'vehicles' ? (
                      <Car className="w-4 h-4 shrink-0 mt-0.5 text-[var(--hy-danger)]" />
                    ) : (
                      <FileWarning className="w-4 h-4 shrink-0 mt-0.5 text-[var(--hy-warning)]" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[var(--hy-text)] truncate">
                        {alert.title}
                      </div>
                      <div className="text-[10px] text-[var(--hy-text-muted)] line-clamp-1 mt-0.5">
                        {alert.subtitle}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                      isOverdue
                        ? 'hy-badge-danger'
                        : isUrgent
                          ? 'hy-badge-warning'
                          : 'hy-badge-primary'
                    }`}
                  >
                    {isOverdue
                      ? isEn
                        ? 'Expired'
                        : 'منقضی'
                      : isUrgent
                        ? isEn
                          ? 'Urgent'
                          : 'فوری'
                        : isEn
                          ? 'Soon'
                          : 'نزدیک'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Financial & Home Operations KPI Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Monthly Spend & Budget */}
        <div className="hy-card p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
              <span className="font-semibold">
                {isEn ? 'Monthly Spend & Loans' : 'مخارج و تعهدات ماه'}
              </span>
              <div className="w-8 h-8 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
                <Receipt className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl font-extrabold text-[var(--hy-text)] tabular-nums">
              {formatCurrency(currentMonthExpenses, language)}
            </div>
            <div className="flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[var(--hy-text-muted)]">
                {isEn ? 'Petty Cash:' : 'مانده تنخواه:'}
              </span>
              <span
                className={`font-bold ${
                  remainingPettyCash >= 0 ? 'text-[var(--hy-success)]' : 'text-[var(--hy-danger)]'
                }`}
              >
                {formatCurrency(remainingPettyCash, language)}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[var(--hy-border)]">
            <div className="flex items-center justify-between text-[11px] text-[var(--hy-text-subtle)] tabular-nums">
              <span>
                {isEn ? 'Budget:' : 'بودجه:'}{' '}
                {budgetLimit > 0
                  ? formatCurrency(budgetLimit, language)
                  : isEn
                    ? 'Not set'
                    : 'تعیین نشده'}
              </span>
              <span className="font-bold text-[var(--hy-text)]">
                {toPersianDigits(budgetPercentage, language)}٪
              </span>
            </div>
            <div className="w-full bg-[var(--hy-surface-muted)] rounded-full h-1.5 overflow-hidden">
              <motion.div
                className="h-full rounded-full"
                initial={false}
                animate={{ width: `${budgetPercentage}%` }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 240, damping: 28 }
                }
                style={{
                  backgroundColor:
                    budgetPercentage > 90 ? 'var(--hy-danger)' : 'var(--hy-primary)',
                }}
              />
            </div>
          </div>
        </div>

        {/* KPI 2: Upcoming Bills & Installments */}
        <div className="hy-card p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
              <span className="font-semibold">
                {isEn ? 'Pending Bills & Loans' : 'قبوض و اقساط پیش‌رو'}
              </span>
              <div className="w-8 h-8 rounded-xl hy-badge-warning flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl font-extrabold text-[var(--hy-text)] tabular-nums">
              {formatCurrency(unpaidBillsTotal + installmentSummary.pendingMonthlyCommitment, language)}
            </div>
            <p className="text-[11px] text-[var(--hy-text-muted)] tabular-nums">
              {toPersianDigits(unpaidBills.length, language)}{' '}
              {isEn ? 'unpaid bills' : 'قبض در انتظار'} ·{' '}
              {toPersianDigits(installmentSummary.activeCount, language)}{' '}
              {isEn ? 'active plans' : 'قسط فعال'}
            </p>
          </div>

          <div className="pt-2.5 border-t border-[var(--hy-border)] flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className="text-[var(--hy-primary)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{isEn ? 'Manage Bills' : 'مدیریت قبوض'}</span>
              {ArrowIcon}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('installments')}
              className="text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] font-medium cursor-pointer"
            >
              {isEn ? 'Installments' : 'اقساط'}
            </button>
          </div>
        </div>

        {/* KPI 3: Shopping & Warehouse Status */}
        <div className="hy-card p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
              <span className="font-semibold">
                {isEn ? 'Shopping & Pantry' : 'خرید و موجودی انبارک'}
              </span>
              <div className="w-8 h-8 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl font-extrabold text-[var(--hy-text)] tabular-nums">
              {toPersianDigits(pendingShopping.length, language)}{' '}
              <span className="text-sm font-semibold text-[var(--hy-text-muted)]">
                {isEn ? 'to buy' : 'قلم خرید'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--hy-text-muted)] tabular-nums">
              {toPersianDigits(inventoryItems.length, language)}{' '}
              {isEn ? 'stocked items' : 'کالای انبارک'} ·{' '}
              <span
                className={
                  lowStockInventory.length > 0 ? 'text-[var(--hy-warning-text)] font-semibold' : ''
                }
              >
                {toPersianDigits(lowStockInventory.length, language)}{' '}
                {isEn ? 'low stock' : 'کسری موجودی'}
              </span>
            </p>
          </div>

          <div className="pt-2.5 border-t border-[var(--hy-border)] flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => onNavigate('shopping')}
              className="text-[var(--hy-primary)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{isEn ? 'Shopping & Stock' : 'خرید و انبارک'}</span>
              {ArrowIcon}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] font-medium cursor-pointer tabular-nums"
            >
              {toPersianDigits(pendingTasks.length, language)} {isEn ? 'tasks' : 'وظیفه'}
            </button>
          </div>
        </div>

        {/* KPI 4: Repairs, Assets & Family */}
        <div className="hy-card p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
              <span className="font-semibold">
                {isEn ? 'Repairs & Assets' : 'تعمیرات و تجهیزات'}
              </span>
              <div className="w-8 h-8 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl font-extrabold text-[var(--hy-text)] tabular-nums">
              {toPersianDigits(activeRepairs.length, language)}{' '}
              <span className="text-sm font-semibold text-[var(--hy-text-muted)]">
                {isEn ? 'open repairs' : 'تعمیر جاری'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--hy-text-muted)] tabular-nums">
              {toPersianDigits(assets.length, language)} {isEn ? 'assets' : 'دستگاه خانه'} ·{' '}
              {toPersianDigits(schedules.length, language)} {isEn ? 'schedules' : 'سرویس دوره‌ای'}
            </p>
          </div>

          <div className="pt-2.5 border-t border-[var(--hy-border)] flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={() => onNavigate('maintenance')}
              className="text-[var(--hy-primary)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{isEn ? 'Track Repairs' : 'پیگیری تعمیرات'}</span>
              {ArrowIcon}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assets')}
              className="text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] font-medium cursor-pointer"
            >
              {isEn ? 'Assets' : 'اموال'}
            </button>
          </div>
        </div>
      </section>

      {/* 4. Today's Tasks & Schedule + Smart Assistant Suggestions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Tasks & Schedule */}
        <div className="lg:col-span-7 hy-card p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--hy-border)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--hy-text)] truncate">
                    {isEn ? "Today's Tasks & Responsibilities" : 'وظایف و برنامه امروز'}
                  </h2>
                  <p className="text-[11px] text-[var(--hy-text-muted)] tabular-nums">
                    {isEn
                      ? `${myPendingTasks.length} assigned to you · ${pendingTasks.length} total open`
                      : `${toPersianDigits(myPendingTasks.length)} مورد برای شما · ${toPersianDigits(pendingTasks.length)} وظیفه باز`}
                  </p>
                </div>
              </div>

              <div className="hy-segmented text-[11px]">
                <button
                  type="button"
                  onClick={() => setTaskScope('mine')}
                  className={`hy-segmented-btn cursor-pointer ${
                    taskScope === 'mine' ? 'hy-segmented-btn-active' : ''
                  }`}
                >
                  {isEn ? 'Mine' : 'کارهای من'} ({toPersianDigits(myPendingTasks.length, language)})
                </button>
                <button
                  type="button"
                  onClick={() => setTaskScope('all')}
                  className={`hy-segmented-btn cursor-pointer ${
                    taskScope === 'all' ? 'hy-segmented-btn-active' : ''
                  }`}
                >
                  {isEn ? 'All' : 'همه'} ({toPersianDigits(pendingTasks.length, language)})
                </button>
              </div>
            </div>

            {displayedTasks.length === 0 ? (
              <EmptyState
                compact
                icon={<UserCheck className="w-5 h-5" />}
                title={
                  taskScope === 'mine'
                    ? isEn
                      ? 'All your assigned tasks are done'
                      : 'همه وظایف محول‌شده به شما انجام شده است'
                    : isEn
                      ? 'No open household tasks'
                      : 'هیچ وظیفه معوقه‌ای در خانه باقی نمانده است'
                }
                action={
                  <button
                    type="button"
                    onClick={() => onNavigate('tasks')}
                    className="hy-btn-soft px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    {isEn ? 'Open Tasks Board' : 'ثبت یا مشاهده وظایف'}
                  </button>
                }
              />
            ) : (
              <div className="divide-y divide-[var(--hy-border)]">
                <AnimatePresence mode="popLayout" initial={false}>
                  {displayedTasks.slice(0, 6).map((task) => {
                    const canComplete = canUserCompleteTask(task, {
                      memberId: currentMemberId,
                      userName: activeUserName,
                    });
                    const isUrgent = task.priority === 'high' || task.priority === 'urgent';
                    const isCompleting = Boolean(completingTaskIds[task.id]);

                    return (
                      <motion.div
                        key={task.id}
                        layout={!prefersReducedMotion}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={
                          isCompleting && !prefersReducedMotion
                            ? { opacity: 0.9, scale: 0.985 }
                            : { opacity: 1, scale: 1 }
                        }
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : {
                                opacity: 0,
                                y: -6,
                                scale: 0.96,
                                transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] },
                              }
                        }
                        transition={{
                          layout: { type: 'spring', stiffness: 420, damping: 34 },
                          duration: 0.2,
                        }}
                        className={`hy-hover-row py-3 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 transition-colors duration-200 ${
                          isCompleting ? 'bg-[var(--hy-success-soft)]/70' : ''
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2.5">
                          {canComplete && (
                            <button
                              type="button"
                              onClick={() => handleAnimatedDashboardTaskToggle(task.id)}
                              disabled={isCompleting}
                              aria-label={isEn ? 'Mark task done' : 'انجام شد'}
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                isCompleting
                                  ? 'border-[var(--hy-success)] bg-[var(--hy-success)] text-white'
                                  : 'border-[var(--hy-border-strong)] hover:border-[var(--hy-success)] hover:bg-[var(--hy-success-soft)]'
                              }`}
                            >
                              {isCompleting && (
                                <svg
                                  className="w-3 h-3"
                                  viewBox="0 0 14 14"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.4"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <motion.path
                                    d="M2.8 7.3L5.6 10.1L11.2 4.2"
                                    initial={{ pathLength: 0 }}
                                    animate={{ pathLength: 1 }}
                                    transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                                  />
                                </svg>
                              )}
                            </button>
                          )}

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="relative inline-block min-w-0 truncate">
                                <span
                                  className={`text-xs font-semibold truncate transition-colors duration-200 ${
                                    isCompleting
                                      ? 'text-[var(--hy-text-muted)]'
                                      : 'text-[var(--hy-text)]'
                                  }`}
                                >
                                  {task.title}
                                </span>
                                <motion.span
                                  aria-hidden="true"
                                  initial={false}
                                  animate={{
                                    scaleX: isCompleting ? 1 : 0,
                                    opacity: isCompleting ? 0.75 : 0,
                                  }}
                                  transition={{
                                    duration: prefersReducedMotion ? 0 : 0.24,
                                    ease: [0.16, 1, 0.3, 1],
                                  }}
                                  className={`pointer-events-none absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 rounded-full bg-[var(--hy-success)] ${
                                    isEn ? 'origin-left' : 'origin-right'
                                  }`}
                                />
                              </span>
                              {!isCompleting && isUrgent && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md hy-badge-danger shrink-0">
                                  {task.priority === 'urgent'
                                    ? isEn
                                      ? 'Urgent'
                                      : 'فوری'
                                    : isEn
                                      ? 'High'
                                      : 'ضروری'}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--hy-text-subtle)] truncate tabular-nums">
                              {isEn ? 'Due:' : 'مهلت:'} {toPersianDigits(task.dueDate, language)} ·{' '}
                              {task.assignedToMemberName}
                            </div>
                          </div>
                        </div>

                        {canComplete ? (
                          isCompleting ? (
                            <motion.span
                              initial={prefersReducedMotion ? false : { scale: 0.9, opacity: 0.7 }}
                              animate={{ scale: 1, opacity: 1 }}
                              className="hy-badge-success shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isEn ? 'Completed' : 'تکمیل شد ✓'}</span>
                            </motion.span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAnimatedDashboardTaskToggle(task.id)}
                              className="hy-btn-soft shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isEn ? 'Done' : 'انجام شد'}</span>
                            </button>
                          )
                        ) : (
                          <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-subtle)] text-[11px] font-medium whitespace-nowrap">
                            <Lock className="w-3 h-3" />
                            <span>{task.assignedToMemberName}</span>
                          </span>
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--hy-border)] flex items-center justify-between text-xs">
            <span className="text-[11px] text-[var(--hy-text-subtle)]">
              {isEn ? 'Coordinate chores across family members' : 'هماهنگی کارهای روزانه بین اعضای خانواده'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-[var(--hy-primary)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{isEn ? 'All Tasks' : 'مشاهده همه وظایف'}</span>
              {ArrowIcon}
            </button>
          </div>
        </div>

        {/* Smart Assistant Proactive Suggestions */}
        <div className="lg:col-span-5 hy-card p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--hy-border)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--hy-text)] truncate">
                    {isEn ? 'Smart Assistant Insights' : 'پیشنهادهای هوشمند دستیار'}
                  </h2>
                  <p className="text-[11px] text-[var(--hy-text-muted)] truncate">
                    {isEn ? 'Actionable priorities based on live home data' : 'اولویت‌های پیشنهادی بر اساس وضعیت فعلی خانه'}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {smartSuggestions.map((sug) => {
                const badgeClass =
                  sug.tone === 'danger'
                    ? 'hy-badge-danger'
                    : sug.tone === 'warning'
                      ? 'hy-badge-warning'
                      : sug.tone === 'success'
                        ? 'hy-badge-success'
                        : 'hy-badge-primary';

                return (
                  <div
                    key={sug.id}
                    className="p-3 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${badgeClass}`}>
                          {sug.tone === 'danger' || sug.tone === 'warning'
                            ? isEn
                              ? 'Attention'
                              : 'اولویت'
                            : isEn
                              ? 'Tip'
                              : 'پیشنهاد'}
                        </span>
                        <span className="text-xs font-bold text-[var(--hy-text)] truncate">
                          {sug.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--hy-text-muted)] leading-relaxed">
                        {sug.detail}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(sug.targetModule)}
                      className="hy-btn-soft shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {sug.actionLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--hy-border)] flex items-center justify-between text-xs">
            <span className="text-[11px] text-[var(--hy-text-subtle)]">
              {isEn ? 'Interactive chat & receipt scanning' : 'گفتگو، ثبت صوتی و اسکن هوشمند'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="text-[var(--hy-primary)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{isEn ? 'Open Assistant' : 'ورود به دستیار'}</span>
              {ArrowIcon}
            </button>
          </div>
        </div>
      </section>

      {/* 5. Shopping & Warehouse Status + Upcoming Bills & Installments */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Shopping & Warehouse Panel */}
        <div className="hy-card p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--hy-border)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
                  <ShoppingCart className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--hy-text)] truncate">
                    {isEn ? 'Shopping & Warehouse Status' : 'وضعیت خرید و موجودی انبارک'}
                  </h2>
                  <p className="text-[11px] text-[var(--hy-text-muted)] tabular-nums">
                    {toPersianDigits(pendingShopping.length, language)}{' '}
                    {isEn ? 'to buy' : 'قلم خرید'} · {toPersianDigits(lowStockInventory.length, language)}{' '}
                    {isEn ? 'low stock' : 'کمبود انبار'}
                  </p>
                </div>
              </div>

              {effectiveRole !== 'guest' && (
                <button
                  type="button"
                  onClick={() => onOpenAddModal('shopping')}
                  className="hy-btn-soft inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Add' : 'افزودن'}</span>
                </button>
              )}
            </div>

            {lowStockInventory.length > 0 && (
              <div className="hy-alert-warning px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Boxes className="w-4 h-4 shrink-0" />
                  <span className="truncate font-semibold">
                    {isEn
                      ? `Low stock in pantry: ${lowStockInventory.slice(0, 3).map((i) => i.title).join(', ')}`
                      : `کمبود در انبارک: ${lowStockInventory.slice(0, 3).map((i) => i.title).join('، ')}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('shopping')}
                  className="underline font-bold shrink-0 cursor-pointer text-[11px]"
                >
                  {isEn ? 'Restock' : 'تأمین موجودی'}
                </button>
              </div>
            )}

            {pendingShopping.length === 0 ? (
              <EmptyState
                compact
                icon={<Package className="w-5 h-5" />}
                title={isEn ? 'Your shopping list is clear' : 'اقلام خرید خانه تکمیل شده‌اند'}
              />
            ) : (
              <div className="divide-y divide-[var(--hy-border)]">
                <AnimatePresence mode="popLayout" initial={false}>
                  {pendingShopping.slice(0, 5).map((item) => {
                    const isChecking = Boolean(completingShopIds[item.id]);
                    return (
                      <motion.div
                        key={item.id}
                        layout={!prefersReducedMotion}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={
                          isChecking && !prefersReducedMotion
                            ? { opacity: 0.85, scale: 0.985 }
                            : { opacity: 1, scale: 1 }
                        }
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : {
                                opacity: 0,
                                y: -6,
                                scale: 0.96,
                                transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] },
                              }
                        }
                        transition={{
                          layout: { type: 'spring', stiffness: 420, damping: 34 },
                          duration: 0.18,
                        }}
                        className={`hy-hover-row py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 transition-colors duration-200 ${
                          isChecking ? 'bg-[var(--hy-success-soft)]/70' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {onToggleShopping && effectiveRole !== 'guest' ? (
                            <button
                              type="button"
                              onClick={() => handleAnimatedDashboardShoppingToggle(item.id)}
                              disabled={isChecking}
                              aria-label={isEn ? 'Mark purchased' : 'تایید خرید'}
                              className={`p-0.5 rounded-full cursor-pointer shrink-0 transition-colors ${
                                isChecking
                                  ? 'text-[var(--hy-success)]'
                                  : 'text-[var(--hy-text-subtle)] hover:text-[var(--hy-primary)]'
                              }`}
                            >
                              {isChecking ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : (
                                <Circle className="w-4 h-4" />
                              )}
                            </button>
                          ) : (
                            <ShoppingCart className="w-3.5 h-3.5 text-[var(--hy-text-subtle)] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <span
                              className={`text-xs font-semibold truncate block transition-all duration-200 ${
                                isChecking
                                  ? 'line-through text-[var(--hy-text-muted)]'
                                  : 'text-[var(--hy-text)]'
                              }`}
                            >
                              {item.title}
                            </span>
                            <div className="text-[11px] text-[var(--hy-text-subtle)] truncate tabular-nums">
                              {toPersianDigits(item.quantity, language)} {item.unit}
                              {item.listGroup ? ` · ${item.listGroup}` : ''}
                              {item.assignedMemberName ? ` · ${item.assignedMemberName}` : ''}
                            </div>
                          </div>
                        </div>

                        {item.estimatedPrice > 0 && (
                          <span className="text-xs font-semibold text-[var(--hy-text)] tabular-nums shrink-0">
                            {formatCurrency(item.estimatedPrice, language)}
                          </span>
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--hy-border)] flex items-center justify-between text-xs">
            <span className="text-[11px] text-[var(--hy-text-subtle)]">
              {isEn ? 'Auto-syncs with pantry & finance' : 'همگام‌سازی خودکار با انبارک و مخارج'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('shopping')}
              className="text-[var(--hy-primary)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{isEn ? 'Open Shopping' : 'مدیریت کامل خرید'}</span>
              {ArrowIcon}
            </button>
          </div>
        </div>

        {/* Upcoming Utility Bills & Installments */}
        <div className="hy-card p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--hy-border)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
                  <CalendarClock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-bold text-[var(--hy-text)] text-sm truncate">
                    {isEn ? 'Upcoming Bills & Installments' : 'اقساط و قبوض نزدیک'}
                  </h2>
                  <p className="text-[11px] text-[var(--hy-text-muted)] truncate">
                    {isEn ? 'Quick settle & voice alert settings' : 'پرداخت سریع و مدیریت هشدار صوتی'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="hy-btn-soft inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Voice Alerts' : 'هشدار صوتی'}</span>
              </button>
            </div>

            {utilities.length === 0 && activeInstallments.length === 0 ? (
              <EmptyState
                compact
                icon={<Zap className="w-5 h-5" />}
                title={isEn ? 'No upcoming bills or installments' : 'قبض یا قسط فعالی ثبت نشده است'}
              />
            ) : (
              <div className="divide-y divide-[var(--hy-border)]">
                {utilities.slice(0, 3).map((util) => (
                  <div
                    key={util.id}
                    className="hy-hover-row py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg hy-btn-soft flex items-center justify-center font-bold text-[11px] shrink-0">
                        {util.serviceType === 'electricity'
                          ? isEn
                            ? 'EL'
                            : 'برق'
                          : util.serviceType === 'water'
                            ? isEn
                              ? 'WA'
                              : 'آب'
                            : util.serviceType === 'gas'
                              ? isEn
                                ? 'GA'
                                : 'گاز'
                              : isEn
                                ? 'UT'
                                : 'قبض'}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--hy-text)] truncate">
                          {util.title}
                        </div>
                        <div className="text-[11px] text-[var(--hy-text-subtle)] truncate tabular-nums">
                          {isEn ? 'Due:' : 'مهلت:'} {toPersianDigits(util.dueDate, language)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="font-bold text-[var(--hy-text)] tabular-nums">
                        {formatCurrency(util.billAmount, language)}
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleUtility(util.id)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
                          util.paymentStatus === 'paid' ? 'hy-badge-success' : 'hy-btn-primary'
                        }`}
                      >
                        {util.paymentStatus === 'paid'
                          ? isEn
                            ? 'Paid ✓'
                            : 'پرداخت شده ✓'
                          : isEn
                            ? 'Mark Paid'
                            : 'ثبت پرداخت'}
                      </button>
                    </div>
                  </div>
                ))}

                {activeInstallments.slice(0, 2).map((inst) => (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => onNavigate('installments', { itemId: inst.id, itemTitle: inst.title })}
                    className="hy-hover-row w-full text-start py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg hy-badge-warning flex items-center justify-center shrink-0">
                        <CalendarClock className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--hy-text)] truncate">
                          {inst.title}
                        </div>
                        <div className="text-[11px] text-[var(--hy-text-subtle)] truncate tabular-nums">
                          {isEn ? 'Next due:' : 'سررسید بعدی:'}{' '}
                          {toPersianDigits(inst.nextDueDate, language)}
                        </div>
                      </div>
                    </div>
                    <div className="font-bold text-[var(--hy-text)] tabular-nums shrink-0">
                      {formatCurrency(inst.installmentAmount, language)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[var(--hy-border)] flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] font-medium cursor-pointer tabular-nums"
            >
              {toPersianDigits(reminders.length, language)} {isEn ? 'active reminders' : 'یادآور فعال'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('installments')}
              className="text-[var(--hy-primary)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{isEn ? 'All Installments' : 'همه اقساط و قبوض'}</span>
              {ArrowIcon}
            </button>
          </div>
        </div>
      </section>

      {/* 6. Financial Analytics & Next-Month Expense Forecast (SMA) */}
      <section className="hy-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--hy-border)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-bold text-[var(--hy-text)] text-sm">
                {isEn
                  ? `Expense Analytics & Next-Month Forecast (${smaForecast.nextMonthLabel})`
                  : `تحلیل مخارج و پیش‌بینی ماه آینده (${smaForecast.nextMonthLabel})`}
              </h2>
              <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
                {smaForecast.monthsWithData > 0
                  ? isEn
                    ? `Simple Moving Average (SMA-${smaForecast.smaWindow}) over ${smaForecast.monthsWithData} recorded month(s)`
                    : `برآورد هوشمند و پیشنهاد بودجه با میانگین متحرک (${toPersianDigits(smaForecast.smaWindow, language)} ماهه)`
                  : isEn
                    ? 'Simple Moving Average budget recommendation based on spending history'
                    : 'پیشنهاد سقف بودجه ماهانه بر اساس سوابق هزینه‌های خانواده'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isAdminOrOwner && smaForecast.suggestedBudget > 0 && onApplySuggestedBudget && (
              <button
                type="button"
                onClick={() =>
                  onApplySuggestedBudget(smaForecast.suggestedBudget, smaForecast.nextMonthLabel)
                }
                className="hy-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>{isEn ? 'Apply Suggested Budget' : 'اعمال بودجه پیشنهادی'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('forecast')}
              className="hy-btn-soft inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{isEn ? 'Full Forecast' : 'پیش‌بینی کامل'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="text-xs text-[var(--hy-primary)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{isEn ? 'Open Finance' : 'امور مالی'}</span>
              {ArrowIcon}
            </button>
          </div>
        </div>

        {smaForecast.series.length === 0 ? (
          <EmptyState
            icon={<TrendingUp className="w-6 h-6" />}
            title={
              isEn
                ? 'No expense history recorded yet'
                : 'هنوز تراکنش هزینه‌ای برای ترسیم نمودار ثبت نشده است'
            }
            description={
              isEn
                ? 'Once you log household expenses, this chart tracks monthly trends and suggests next month’s budget automatically.'
                : 'با ثبت اولین هزینه‌های خانه، روند ماهانه و مبلغ بودجه پیشنهادی ماه بعد اینجا نمایش داده می‌شود.'
            }
            action={
              <button
                type="button"
                onClick={() => onOpenAddModal('transaction')}
                className="hy-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Log First Expense' : 'ثبت اولین هزینه'}</span>
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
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
                        ? `${toPersianDigits((v / 1000000).toFixed(1), language)}${isEn ? 'M' : 'م'}`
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
                  <Legend wrapperStyle={{ fontSize: '10px', fontFamily: 'Vazirmatn, sans-serif' }} />
                  {budgetLimit > 0 && (
                    <ReferenceLine
                      y={budgetLimit}
                      stroke="var(--hy-danger)"
                      strokeDasharray="4 4"
                      label={{
                        value: isEn ? 'Current Budget' : 'بودجه فعلی',
                        position: 'insideTopRight',
                        fill: 'var(--hy-danger)',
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
                    name={
                      isEn
                        ? `SMA (${smaForecast.smaWindow}-mo)`
                        : `خط میانگین متحرک (${toPersianDigits(smaForecast.smaWindow, language)} ماهه)`
                    }
                    stroke="#D4821C"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#D4821C', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-5 divide-y divide-[var(--hy-border)] border-t lg:border-t-0 lg:border-s border-[var(--hy-border)] lg:ps-5">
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
                  <div className="text-end text-[11px] tabular-nums">
                    <span className="text-[var(--hy-text-muted)] block">
                      {isEn ? 'vs prior month' : 'نسبت به ماه قبل'}
                    </span>
                    <span
                      className={`font-bold ${
                        smaForecast.trendDeltaPercent > 5
                          ? 'text-[var(--hy-danger)]'
                          : smaForecast.trendDeltaPercent < -5
                            ? 'text-[var(--hy-success)]'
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
                <div className="text-end text-[11px] tabular-nums">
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
                    {isEn ? 'Top Category Allocations:' : 'سهم پیشنهادی سرفصل‌های اصلی:'}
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

      {/* 7. Unified Household Calendar */}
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
        language={language}
      />

      {/* 8. Family Activity & Recent Activity Timeline */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Family Activity */}
        <div className="hy-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--hy-border)]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-[var(--hy-text)] text-sm">
                  {isEn ? 'Family Member Activity' : 'وضعیت و فعالیت اعضای خانواده'}
                </h2>
                <p className="text-xs text-[var(--hy-text-muted)]">
                  {isEn
                    ? 'Active workload per household member'
                    : 'مسئولیت‌های باز و اقلام خرید هر عضو'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('family')}
              className="text-xs text-[var(--hy-primary)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{isEn ? 'Manage' : 'مدیریت اعضا'}</span>
              {ArrowIcon}
            </button>
          </div>

          {memberActivityList.length === 0 ? (
            <EmptyState
              compact
              icon={<Users className="w-5 h-5" />}
              title={isEn ? 'No family members listed yet' : 'هنوز عضوی به این خانه اضافه نشده است'}
            />
          ) : (
            <div className="divide-y divide-[var(--hy-border)]">
              {memberActivityList.map(({ member, openTaskCount, openShopCount }) => {
                const avatar = resolveBundledAssetUrl(member.avatar) || defaultUserAvatarImg;
                const isImg = isImageAvatarValue(avatar);
                return (
                  <div
                    key={member.id}
                    className="hy-hover-row py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isImg ? (
                        <img
                          src={avatar}
                          alt={member.name}
                          className="w-8 h-8 rounded-full object-cover border border-[var(--hy-border)] shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-center text-sm shrink-0">
                          {avatar}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--hy-text)] truncate">
                          {member.name}
                        </div>
                        <div className="text-[11px] text-[var(--hy-text-subtle)] truncate">
                          {member.relation || getRoleLabel(member.role)}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-[var(--hy-text-muted)] tabular-nums shrink-0 font-medium">
                      {toPersianDigits(openTaskCount, language)} {isEn ? 'tasks' : 'وظیفه'} ·{' '}
                      <span className="text-[var(--hy-primary)] font-semibold">
                        {toPersianDigits(openShopCount, language)} {isEn ? 'shopping' : 'خرید'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Activity Feed */}
        <div className="hy-card p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--hy-border)]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-[var(--hy-text)] text-sm">
                  {isEn ? 'Recent Family Activity' : 'فعالیت اخیر اعضای خانواده'}
                </h2>
                <p className="text-xs text-[var(--hy-text-muted)]">
                  {isEn
                    ? 'Latest transactions, repairs & system alerts'
                    : 'آخرین تراکنش‌ها، تعمیرات و اعلان‌های خانه'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="text-xs text-[var(--hy-primary)] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{isEn ? 'Ledger' : 'دفتر مالی'}</span>
              {ArrowIcon}
            </button>
          </div>

          {recentActivityItems.length === 0 ? (
            <EmptyState
              compact
              icon={<Activity className="w-5 h-5" />}
              title={isEn ? 'No recent activity recorded' : 'هنوز رویداد یا فعالیتی ثبت نشده است'}
            />
          ) : (
            <div className="divide-y divide-[var(--hy-border)]">
              {recentActivityItems.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onNavigate(entry.targetModule)}
                  className="hy-hover-row w-full text-start py-2.5 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-center shrink-0 text-[var(--hy-primary)]">
                      {entry.kind === 'notification' ? (
                        <Bell className="w-3.5 h-3.5" />
                      ) : entry.kind === 'transaction' ? (
                        <Receipt className="w-3.5 h-3.5" />
                      ) : (
                        <Wrench className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--hy-text)] truncate">
                        {entry.title}
                      </div>
                      <div className="text-[11px] text-[var(--hy-text-muted)] truncate tabular-nums">
                        {entry.subtitle}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] text-[var(--hy-text-subtle)] shrink-0 tabular-nums">
                    {entry.meta}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
