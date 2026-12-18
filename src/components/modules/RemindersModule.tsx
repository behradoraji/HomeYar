import React, { useState, useMemo, useEffect } from 'react';
import {
  AppLanguage,
  ReminderItem,
  NavigationModule,
  TaskItem,
  MaintenanceIssue,
  PeriodicMaintenanceSchedule,
  UtilityService,
  FamilyMember,
  InstallmentPlan,
  Vehicle,
  CalendarNote,
  UserRole,
  NavigationDeepLink,
} from '../../types';
import { REMINDER_TYPE_TO_MODULE } from '../../services/storageService';
import { toPersianDigits } from '../../utils/formatters';
import {
  PERSIAN_MONTHS,
  PERSIAN_WEEK_DAYS_FULL,
  getDaysInPersianMonth,
  getPersianMonthFirstWeekday,
  getTodayPersian,
  parsePersianDate,
  formatToPersianDateStr,
  getDaysUntilPersianDate,
  addPersianMonths,
} from '../../utils/persianDate';
import {
  Plus,
  Clock,
  CheckCircle,
  ExternalLink,
  Calendar as CalendarIcon,
  List,
  Zap,
  Wrench,
  Shield,
  FileText,
  ShoppingCart,
  Users,
  ChevronRight,
  ChevronLeft,
  Send,
  BellRing,
  Check,
  CreditCard,
  Car,
  StickyNote,
  Trash2,
  Mic,
  Volume2,
  Square,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { CurrencyInput } from '../common/CurrencyInput';
import { AudioAlertStudio } from '../common/AudioAlertStudio';
import {
  AUDIO_CONFIG_UPDATED_EVENT,
  AudioAlertConfig,
  AudioAlertScope,
  getAudioAlertConfig,
  playProfileAudioAlert,
  stopActiveAlertAudio,
} from '../../utils/customAudioAlert';

export interface ReminderSyncOptions {
  syncToModule: boolean;
  amount?: number;
  vehicleId?: string;
}

interface RemindersModuleProps {
  homeId: string;
  reminders: ReminderItem[];
  tasks?: TaskItem[];
  maintenanceIssues?: MaintenanceIssue[];
  schedules?: PeriodicMaintenanceSchedule[];
  utilities?: UtilityService[];
  installments?: InstallmentPlan[];
  vehicles?: Vehicle[];
  calendarNotes?: CalendarNote[];
  familyMembers?: FamilyMember[];
  currentUserRole?: UserRole;
  language?: AppLanguage;
  onDismissReminder: (reminderId: string) => void;
  onAddReminder: (
    reminder: Omit<ReminderItem, 'id' | 'isDismissed'>,
    syncOptions?: ReminderSyncOptions
  ) => void;
  onAddCalendarNote?: (note: {
    date: string;
    eventId?: string;
    eventTitle?: string;
    note: string;
  }) => void;
  onDeleteCalendarNote?: (noteId: string) => void;
  onNotifyMember?: (itemTitle: string, dueDate: string, targetMemberName: string) => void;
  onNavigate: (
    module: NavigationModule,
    target?: Omit<NavigationDeepLink, 'module' | 'token'>
  ) => void;
}

interface CalendarDueEvent {
  id: string;
  sourceId?: string;
  title: string;
  subtitle: string;
  dueDate: string;
  year: number;
  month: number;
  day: number;
  kind: 'task' | 'maintenance' | 'schedule' | 'bill' | 'installment' | 'vehicle' | 'reminder';
  kindLabel: string;
  targetModule: NavigationModule;
  badgeClass: string;
  dotClass: string;
  defaultAssignee?: string;
  isPaidInstallment?: boolean;
  isFutureInstallmentBeyondNext?: boolean;
}

const TYPE_META: Record<
  ReminderItem['type'],
  { label: string; icon: React.ComponentType<{ className?: string }>; color: string }
> = {
  bill: { label: 'سررسید قبوض', icon: Zap, color: 'hy-badge-warning' },
  installment: { label: 'اقساط و وام', icon: CreditCard, color: 'hy-badge-danger' },
  vehicle: { label: 'خودرو و سرویس ماشین', icon: Car, color: 'hy-badge-info' },
  maintenance: { label: 'سرویس و تعمیر', icon: Wrench, color: 'hy-badge-info' },
  warranty: { label: 'انقضای گارانتی', icon: Shield, color: 'hy-badge-success' },
  document: { label: 'انقضای مدارک و بیمه', icon: FileText, color: 'hy-badge-primary' },
  shopping: { label: 'موجودی و خرید', icon: ShoppingCart, color: 'hy-badge-warning' },
  task: { label: 'وظایف خانواده', icon: Users, color: 'hy-badge-neutral' },
};

const TARGET_MODULE_LABELS: Partial<Record<NavigationModule, string>> = {
  services: 'قبوض و خدمات',
  installments: 'مدیریت اقساط',
  vehicles: 'خودرو و سرویس ماشین',
  maintenance: 'تعمیرات و نگهداری',
  assets: 'اموال و گارانتی‌ها',
  documents: 'اسناد و مدارک',
  shopping: 'لیست خرید و انبارک',
  tasks: 'وظایف خانواده',
  finance: 'امور مالی و مخارج',
};

const MODULE_TO_REMINDER_TYPE: Partial<Record<NavigationModule, ReminderItem['type']>> = {
  services: 'bill',
  installments: 'installment',
  vehicles: 'vehicle',
  maintenance: 'maintenance',
  assets: 'warranty',
  documents: 'document',
  shopping: 'shopping',
  tasks: 'task',
};

const VALID_REMINDER_MODULES = new Set<NavigationModule>([
  'services',
  'installments',
  'vehicles',
  'maintenance',
  'assets',
  'documents',
  'shopping',
  'tasks',
  'finance',
]);

const resolveReminderTargetModule = (rem: ReminderItem): NavigationModule => {
  const typeTarget = REMINDER_TYPE_TO_MODULE[rem.type];
  const raw = rem.targetModule as NavigationModule | 'family' | undefined;
  if (raw === 'finance') return 'finance';
  if (typeTarget) return typeTarget;
  if (raw && raw !== 'family' && VALID_REMINDER_MODULES.has(raw as NavigationModule)) {
    return raw as NavigationModule;
  }
  return 'tasks';
};

export const RemindersModule: React.FC<RemindersModuleProps> = ({
  homeId,
  reminders,
  tasks = [],
  maintenanceIssues = [],
  schedules = [],
  utilities = [],
  installments = [],
  vehicles = [],
  calendarNotes = [],
  familyMembers = [],
  currentUserRole = 'owner',
  language = 'fa',
  onDismissReminder,
  onAddReminder,
  onAddCalendarNote,
  onDeleteCalendarNote,
  onNotifyMember,
  onNavigate,
}) => {
  const today = useMemo(() => getTodayPersian(), []);
  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';

  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [filterUrgency, setFilterUrgency] = useState<'all' | 'urgent' | 'normal'>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [audioStudioState, setAudioStudioState] = useState<{
    isOpen: boolean;
    scope: AudioAlertScope;
    itemId: string;
  }>({ isOpen: false, scope: 'bills', itemId: '' });
  const [audioConfig, setAudioConfig] = useState<AudioAlertConfig>(() =>
    getAudioAlertConfig(homeId)
  );
  const [playingEventKey, setPlayingEventKey] = useState<string | null>(null);

  useEffect(() => {
    setAudioConfig(getAudioAlertConfig(homeId));
  }, [homeId]);

  useEffect(() => {
    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent<{ homeId?: string; config?: AudioAlertConfig }>).detail;
      if (detail?.homeId === homeId && detail.config) {
        setAudioConfig(detail.config);
      } else {
        setAudioConfig(getAudioAlertConfig(homeId));
      }
    };
    window.addEventListener(AUDIO_CONFIG_UPDATED_EVENT, handleSync);
    return () => {
      window.removeEventListener(AUDIO_CONFIG_UPDATED_EVENT, handleSync);
      stopActiveAlertAudio();
    };
  }, [homeId]);

  const handleTogglePlayDueAudio = async (
    key: string,
    scope: AudioAlertScope,
    itemId?: string
  ) => {
    if (playingEventKey === key) {
      stopActiveAlertAudio();
      setPlayingEventKey(null);
      return;
    }
    setPlayingEventKey(key);
    await playProfileAudioAlert({
      homeId,
      scope,
      itemId,
      onEnded: () => setPlayingEventKey(null),
    });
  };

  const audioClipsCount = Object.keys(audioConfig.clips).length;

  // Calendar Navigation State (default to current month if it has events, otherwise earliest month with due events)
  const [calYear, setCalYear] = useState(() => {
    const hasTodayEvents =
      tasks.some((t) => !t.isCompleted && t.dueDate && parsePersianDate(t.dueDate).year === today.year && parsePersianDate(t.dueDate).month === today.month) ||
      utilities.some((u) => u.paymentStatus !== 'paid' && u.dueDate && parsePersianDate(u.dueDate).year === today.year && parsePersianDate(u.dueDate).month === today.month) ||
      schedules.some((s) => s.nextDueDate && parsePersianDate(s.nextDueDate).year === today.year && parsePersianDate(s.nextDueDate).month === today.month);
    if (hasTodayEvents) return today.year;
    const firstDateStr =
      utilities.find((u) => u.paymentStatus !== 'paid' && u.dueDate)?.dueDate ||
      tasks.find((t) => !t.isCompleted && t.dueDate)?.dueDate ||
      schedules[0]?.nextDueDate ||
      reminders[0]?.dueDate;
    return firstDateStr ? parsePersianDate(firstDateStr).year : today.year;
  });
  const [calMonth, setCalMonth] = useState(() => {
    const hasTodayEvents =
      tasks.some((t) => !t.isCompleted && t.dueDate && parsePersianDate(t.dueDate).year === today.year && parsePersianDate(t.dueDate).month === today.month) ||
      utilities.some((u) => u.paymentStatus !== 'paid' && u.dueDate && parsePersianDate(u.dueDate).year === today.year && parsePersianDate(u.dueDate).month === today.month) ||
      schedules.some((s) => s.nextDueDate && parsePersianDate(s.nextDueDate).year === today.year && parsePersianDate(s.nextDueDate).month === today.month);
    if (hasTodayEvents) return today.month;
    const firstDateStr =
      utilities.find((u) => u.paymentStatus !== 'paid' && u.dueDate)?.dueDate ||
      tasks.find((t) => !t.isCompleted && t.dueDate)?.dueDate ||
      schedules[0]?.nextDueDate ||
      reminders[0]?.dueDate;
    return firstDateStr ? parsePersianDate(firstDateStr).month : today.month;
  });
  const [selectedDay, setSelectedDay] = useState<number>(() => {
    const hasTodayEvents =
      tasks.some((t) => !t.isCompleted && t.dueDate && parsePersianDate(t.dueDate).year === today.year && parsePersianDate(t.dueDate).month === today.month) ||
      utilities.some((u) => u.paymentStatus !== 'paid' && u.dueDate && parsePersianDate(u.dueDate).year === today.year && parsePersianDate(u.dueDate).month === today.month) ||
      schedules.some((s) => s.nextDueDate && parsePersianDate(s.nextDueDate).year === today.year && parsePersianDate(s.nextDueDate).month === today.month);
    if (hasTodayEvents) return today.day;
    const firstDateStr =
      utilities.find((u) => u.paymentStatus !== 'paid' && u.dueDate)?.dueDate ||
      tasks.find((t) => !t.isCompleted && t.dueDate)?.dueDate ||
      schedules[0]?.nextDueDate ||
      reminders[0]?.dueDate;
    return firstDateStr ? parsePersianDate(firstDateStr).day : today.day;
  });

  // Per-event chosen member & dispatched feedback state for Manager Targeting
  const [selectedAssigneeByEvent, setSelectedAssigneeByEvent] = useState<Record<string, string>>({});
  const [dispatchedEventIds, setDispatchedEventIds] = useState<Record<string, string>>({});

  // Form State
  const [formData, setFormData] = useState<Partial<ReminderItem>>({
    title: '',
    description: '',
    type: 'bill',
    dueDate: today.str,
    urgency: 'urgent',
    targetModule: 'services',
  });
  const [syncToModule, setSyncToModule] = useState(true);
  const [syncAmount, setSyncAmount] = useState(0);
  const [syncVehicleId, setSyncVehicleId] = useState('');

  // Calendar Note State
  const [dayNoteInput, setDayNoteInput] = useState('');
  const [eventNoteDrafts, setEventNoteDrafts] = useState<Record<string, string>>({});
  const [openEventNoteBoxId, setOpenEventNoteBoxId] = useState<string | null>(null);

  // Aggregate all due events across tasks, maintenance, schedules, utilities, reminders
  const allDueEvents: CalendarDueEvent[] = useMemo(() => {
    const events: CalendarDueEvent[] = [];

    tasks
      .filter((t) => !t.isCompleted && t.dueDate)
      .forEach((t) => {
        const p = parsePersianDate(t.dueDate);
        events.push({
          id: `cal_task_${t.id}`,
          sourceId: t.id,
          title: t.title,
          subtitle: `مسئول: ${t.assignedToMemberName}`,
          dueDate: t.dueDate,
          ...p,
          kind: 'task',
          kindLabel: 'وظیفه',
          targetModule: 'tasks',
          badgeClass: 'hy-badge-success',
          dotClass: 'bg-[var(--hy-success)]',
          defaultAssignee: t.assignedToMemberName,
        });
      });

    maintenanceIssues
      .filter((m) => m.status !== 'completed')
      .forEach((m) => {
        const dStr = m.scheduledDate || m.reportedDate;
        if (!dStr) return;
        const p = parsePersianDate(dStr);
        events.push({
          id: `cal_maint_${m.id}`,
          sourceId: m.id,
          title: m.title,
          subtitle: m.assetName ? `دستگاه: ${m.assetName}` : 'تعمیر و نگهداری',
          dueDate: dStr,
          ...p,
          kind: 'maintenance',
          kindLabel: 'تعمیر',
          targetModule: 'maintenance',
          badgeClass: 'hy-badge-info',
          dotClass: 'bg-[var(--hy-info)]',
        });
      });

    schedules.forEach((s) => {
      if (!s.nextDueDate) return;
      const p = parsePersianDate(s.nextDueDate);
      events.push({
        id: `cal_sched_${s.id}`,
        sourceId: s.id,
        title: s.title,
        subtitle: `سرویس دوره‌ای (${s.assetName || 'منزل'})`,
        dueDate: s.nextDueDate,
        ...p,
        kind: 'schedule',
        kindLabel: 'سرویس دوره‌ای',
        targetModule: 'maintenance',
        badgeClass: 'hy-badge-primary',
        dotClass: 'bg-[var(--hy-primary)]',
      });
    });

    utilities
      .filter((u) => u.paymentStatus !== 'paid' && u.dueDate)
      .forEach((u) => {
        const p = parsePersianDate(u.dueDate);
        events.push({
          id: `cal_util_${u.id}`,
          sourceId: u.id,
          title: u.title,
          subtitle: `قبض پرداخت‌نشده · ${u.provider}`,
          dueDate: u.dueDate,
          ...p,
          kind: 'bill',
          kindLabel: 'قبض',
          targetModule: 'services',
          badgeClass: 'hy-badge-warning',
          dotClass: 'bg-[var(--hy-warning)]',
        });
      });

    installments.forEach((inst) => {
      const baseStart =
        inst.startDate ||
        addPersianMonths(inst.nextDueDate || today.str, -Math.max(0, inst.paidInstallments || 0));
      const totalCount = Math.min(Math.max(1, inst.totalInstallments || 1), 120);
      const paidCount = Math.max(0, inst.paidInstallments || 0);

      for (let k = 0; k < totalCount; k += 1) {
        const instDate = addPersianMonths(baseStart, k);
        const p = parsePersianDate(instDate);
        const isPaidMonth = k < paidCount || inst.status === 'completed';
        const isNextPendingMonth = !isPaidMonth && k === paidCount;

        events.push({
          id: `cal_inst_${inst.id}_${k + 1}`,
          sourceId: inst.id,
          title: `قسط ${toPersianDigits(k + 1)} از ${toPersianDigits(totalCount)}: ${inst.title}`,
          subtitle: `${inst.lenderName || 'تسهیلات'} · مبلغ ${toPersianDigits((inst.installmentAmount || 0).toLocaleString())} تومان${isPaidMonth ? ' (پرداخت‌شده)' : ''}`,
          dueDate: instDate,
          ...p,
          kind: 'installment',
          kindLabel: isPaidMonth ? 'قسط پرداخت‌شده' : isNextPendingMonth ? 'قسط پیش‌رو' : 'قسط ماهانه',
          targetModule: 'installments',
          badgeClass: isPaidMonth
            ? 'hy-badge-success'
            : isNextPendingMonth
              ? 'hy-badge-danger'
              : 'hy-badge-danger opacity-80',
          dotClass: isPaidMonth
            ? 'bg-[var(--hy-success)]'
            : isNextPendingMonth
              ? 'bg-[var(--hy-danger)]'
              : 'bg-[var(--hy-danger)] opacity-60',
          isPaidInstallment: isPaidMonth,
          isFutureInstallmentBeyondNext: !isPaidMonth && !isNextPendingMonth,
        });
      }
    });

    vehicles.forEach((v) => {
      const vDates: Array<{ label: string; date?: string }> = [
        { label: 'بیمه شخص ثالث', date: v.thirdPartyInsuranceExpiry },
        { label: 'بیمه بدنه', date: v.bodyInsuranceExpiry },
        { label: 'معاینه فنی', date: v.technicalInspectionExpiry },
        { label: 'سرویس دوره‌ای', date: v.nextServiceDate },
      ];
      vDates.forEach((item, idx) => {
        if (!item.date) return;
        const p = parsePersianDate(item.date);
        events.push({
          id: `cal_veh_${v.id}_${idx}`,
          sourceId: v.id,
          title: `${item.label} ${v.name}`,
          subtitle: v.plateNumber ? `پلاک ${v.plateNumber}` : `${v.brand} ${v.model || ''}`.trim(),
          dueDate: item.date,
          ...p,
          kind: 'vehicle',
          kindLabel: 'خودرو',
          targetModule: 'vehicles',
          badgeClass: 'hy-badge-info',
          dotClass: 'bg-[var(--hy-info)]',
        });
      });
    });

    const syncedEventKeys = new Set(
      events.map(
        (ev) => `${ev.title.trim().toLowerCase()}|${ev.year}-${ev.month}-${ev.day}|${ev.targetModule}`
      )
    );

    reminders.forEach((r) => {
      if (!r.dueDate) return;
      const p = parsePersianDate(r.dueDate);
      const resolvedTarget = resolveReminderTargetModule(r);
      const dedupKey = `${r.title.trim().toLowerCase()}|${p.year}-${p.month}-${p.day}|${resolvedTarget}`;
      if (syncedEventKeys.has(dedupKey)) return;

      events.push({
        id: `cal_rem_${r.id}`,
        sourceId: r.id,
        title: r.title,
        subtitle: r.description || TYPE_META[r.type]?.label || 'یادآور',
        dueDate: r.dueDate,
        ...p,
        kind: 'reminder',
        kindLabel: TYPE_META[r.type]?.label || 'یادآور',
        targetModule: resolvedTarget,
        badgeClass:
          r.urgency === 'urgent' ? 'hy-badge-danger' : 'hy-badge-primary',
        dotClass: r.urgency === 'urgent' ? 'bg-[var(--hy-danger)]' : 'bg-[var(--hy-primary)]',
      });
    });

    return events;
  }, [tasks, maintenanceIssues, schedules, utilities, installments, vehicles, reminders, today.str]);

  // Events due within 3 days or overdue -> Manager Due Alerts
  const dueOrOverdueAlerts = useMemo(() => {
    return allDueEvents
      .filter((ev) => !ev.isPaidInstallment && !ev.isFutureInstallmentBeyondNext)
      .map((ev) => ({
        ...ev,
        daysLeft: getDaysUntilPersianDate(ev.dueDate),
      }))
      .filter((ev) => ev.daysLeft <= 3)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [allDueEvents]);

  // Distinct months with events (helpful for jumping when viewing an empty month)
  const monthsWithEvents = useMemo(() => {
    const map = new Map<string, { year: number; month: number; count: number }>();
    allDueEvents.forEach((ev) => {
      const key = `${ev.year}-${ev.month}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { year: ev.year, month: ev.month, count: 1 });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => a.year * 100 + a.month - (b.year * 100 + b.month)
    );
  }, [allDueEvents]);

  // Calendar grid calculations
  const daysInMonth = getDaysInPersianMonth(calMonth - 1, calYear);
  const firstWeekday = getPersianMonthFirstWeekday(calYear, calMonth); // 0=Sat .. 6=Fri
  const currentMonthEvents = useMemo(
    () => allDueEvents.filter((ev) => ev.year === calYear && ev.month === calMonth),
    [allDueEvents, calYear, calMonth]
  );

  const eventsByDay = useMemo(() => {
    const map: Record<number, CalendarDueEvent[]> = {};
    currentMonthEvents.forEach((ev) => {
      if (!map[ev.day]) map[ev.day] = [];
      map[ev.day].push(ev);
    });
    return map;
  }, [currentMonthEvents]);

  const notesByDay = useMemo(() => {
    const map: Record<number, CalendarNote[]> = {};
    calendarNotes.forEach((cn) => {
      const p = parsePersianDate(cn.date);
      if (p.year === calYear && p.month === calMonth) {
        if (!map[p.day]) map[p.day] = [];
        map[p.day].push(cn);
      }
    });
    return map;
  }, [calendarNotes, calYear, calMonth]);

  const safeSelectedDay = Math.min(selectedDay, daysInMonth);
  const selectedDateStr = formatToPersianDateStr(calYear, calMonth, safeSelectedDay);
  const selectedDayEvents = eventsByDay[safeSelectedDay] || [];
  const selectedDayNotes = notesByDay[safeSelectedDay] || [];

  const handlePrevMonth = () => {
    if (calMonth === 1) {
      setCalMonth(12);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
    setSelectedDay(1);
  };

  const handleNextMonth = () => {
    if (calMonth === 12) {
      setCalMonth(1);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
    setSelectedDay(1);
  };

  const handleJumpToToday = () => {
    setCalYear(today.year);
    setCalMonth(today.month);
    setSelectedDay(today.day);
  };

  const handleDispatchMemberNotification = (ev: {
    id: string;
    title: string;
    dueDate: string;
    defaultAssignee?: string;
  }) => {
    if (!onNotifyMember) return;
    const chosen =
      selectedAssigneeByEvent[ev.id] ||
      ev.defaultAssignee ||
      familyMembers[0]?.name ||
      'اعضای خانواده';
    onNotifyMember(ev.title, ev.dueDate, chosen);
    setDispatchedEventIds((prev) => ({ ...prev, [ev.id]: chosen }));
  };

  const handleSaveReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title?.trim()) return;

    const chosenTarget =
      formData.targetModule && VALID_REMINDER_MODULES.has(formData.targetModule)
        ? formData.targetModule
        : REMINDER_TYPE_TO_MODULE[(formData.type as ReminderItem['type']) || 'task'] || 'tasks';
    const chosenType =
      (formData.type as ReminderItem['type']) ||
      MODULE_TO_REMINDER_TYPE[chosenTarget] ||
      'task';
    const savedDueDate = formData.dueDate || today.str;

    onAddReminder(
      {
        homeId,
        title: formData.title.trim(),
        description: formData.description || '',
        type: chosenType,
        dueDate: savedDueDate,
        urgency: formData.urgency || 'normal',
        targetModule: chosenTarget,
      },
      {
        syncToModule,
        amount: syncAmount > 0 ? syncAmount : undefined,
        vehicleId: syncVehicleId || undefined,
      }
    );

    const parsedSaved = parsePersianDate(savedDueDate);
    setCalYear(parsedSaved.year);
    setCalMonth(parsedSaved.month);
    setSelectedDay(parsedSaved.day);

    setIsAddModalOpen(false);
    setFormData({
      title: '',
      description: '',
      type: 'bill',
      dueDate: today.str,
      urgency: 'urgent',
      targetModule: 'services',
    });
    setSyncToModule(true);
    setSyncAmount(0);
    setSyncVehicleId('');
  };

  const filteredReminders = reminders.filter((rem) => {
    if (filterUrgency === 'all') return true;
    return rem.urgency === filterUrgency;
  });

  const urgentCount = reminders.filter((r) => r.urgency === 'urgent').length;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="hy-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span>مرکز هوشمند هشدارها و تقویم سررسیدها</span>
            <span aria-hidden="true">·</span>
            <span>{toPersianDigits(allDueEvents.length)} رویداد ثبت‌شده</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            تقویم سررسیدها، یادآورها و مدیریت اطلاع‌رسانی اعضا
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            مشاهده یکپارچه سررسید تعمیرات، سرویس‌های دوره‌ای، وظایف و قبوض و ارسال نوتیف هدفمند به اعضا
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* View Toggle */}
          <div className="hy-segmented">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`hy-segmented-btn flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'calendar' ? 'hy-segmented-btn-active' : ''
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5 shrink-0" />
              <span>تقویم ماهانه</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`hy-segmented-btn flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'list' ? 'hy-segmented-btn-active' : ''
              }`}
            >
              <List className="w-3.5 h-3.5 shrink-0" />
              <span>نمای لیستی ({toPersianDigits(reminders.length)})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAudioStudioState({ isOpen: true, scope: 'bills', itemId: '' })}
            className="hy-btn-soft flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            title="ضبط یا آپلود فایل صوتی یادآور برای سررسید قبوض و اقساط"
          >
            <Mic className="w-3.5 h-3.5 shrink-0" />
            <span>
              هشدار صوتی قبوض و اقساط
              {audioClipsCount > 0 ? ` (${toPersianDigits(audioClipsCount)})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormData({
                title: '',
                description: '',
                type: 'bill',
                dueDate: today.str,
                urgency: 'urgent',
                targetModule: 'services',
              });
              setSyncToModule(true);
              setSyncAmount(0);
              setSyncVehicleId('');
              setIsAddModalOpen(true);
            }}
            className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer shadow-xs whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>تنظیم یادآور جدید</span>
          </button>
        </div>
      </div>

      {/* Manager Due-Date Alert & Targeted Member Notification Dispatch */}
      {dueOrOverdueAlerts.length > 0 && (
        <div className="hy-alert-warning p-4 sm:p-5 rounded-2xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="hy-badge-warning p-2 rounded-xl shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-[var(--hy-text)]">
                  پیام به مدیر: {toPersianDigits(dueOrOverdueAlerts.length)} مورد به زمان سررسید رسیده یا معوق است
                </h3>
                <p className="text-[11px] text-[var(--hy-text-muted)]">
                  {isAdminOrOwner
                    ? 'می‌توانید برای هر مورد مشخص کنید نوتیفیکیشن یادآوری برای کدام یک از اعضای خانواده ارسال شود.'
                    : 'موارد نزدیک به سررسید که نیازمند پیگیری هستند:'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {dueOrOverdueAlerts.slice(0, 6).map((ev) => {
              const chosenAssignee =
                selectedAssigneeByEvent[ev.id] ||
                ev.defaultAssignee ||
                familyMembers[0]?.name ||
                '';
              const sentTo = dispatchedEventIds[ev.id];

              return (
                <div
                  key={ev.id}
                  className="hy-card p-3 rounded-xl border-[var(--hy-warning-border)] flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap ${ev.badgeClass}`}
                        >
                          {ev.kindLabel}
                        </span>
                        <span className="text-[10px] font-semibold text-[var(--hy-danger-text)] tabular-nums">
                          {ev.daysLeft < 0
                            ? `گذشته (${toPersianDigits(ev.dueDate)})`
                            : ev.daysLeft === 0
                              ? 'سررسید امروز'
                              : `${toPersianDigits(ev.daysLeft)} روز مانده`}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-[var(--hy-text)] truncate">{ev.title}</h4>
                      <span className="text-[11px] text-[var(--hy-text-muted)] block truncate">{ev.subtitle}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {(ev.kind === 'bill' || ev.kind === 'installment') && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleTogglePlayDueAudio(
                                `due_${ev.id}`,
                                ev.kind === 'installment' ? 'installments' : 'bills',
                                ev.sourceId
                              )
                            }
                            className="hy-icon-btn p-1.5 rounded-lg cursor-pointer"
                            style={{
                              color:
                                playingEventKey === `due_${ev.id}`
                                  ? 'var(--hy-primary)'
                                  : 'var(--hy-text-muted)',
                            }}
                            title="پخش هشدار صوتی سررسید"
                          >
                            {playingEventKey === `due_${ev.id}` ? (
                              <Square className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAudioStudioState({
                                isOpen: true,
                                scope: ev.kind === 'installment' ? 'installments' : 'bills',
                                itemId: ev.sourceId || '',
                              })
                            }
                            className="hy-icon-btn p-1.5 rounded-lg cursor-pointer text-[var(--hy-text-muted)]"
                            title="ضبط یا آپلود فایل صوتی برای این سررسید"
                          >
                            <Mic className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(ev.targetModule, {
                            itemId: ev.sourceId,
                            itemTitle: ev.title,
                            itemKind: ev.kind,
                            dueDate: ev.dueDate,
                          })
                        }
                        className="text-[11px] font-semibold text-[var(--hy-primary)] hover:underline shrink-0 cursor-pointer flex items-center gap-1 whitespace-nowrap"
                      >
                        <span>مشاهده در {TARGET_MODULE_LABELS[ev.targetModule] || 'ماژول مرتبط'}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    </div>
                  </div>

                  {isAdminOrOwner && onNotifyMember && familyMembers.length > 0 && (
                    <div className="pt-2 border-t border-[var(--hy-border)] flex items-center gap-2">
                      <select
                        value={chosenAssignee}
                        onChange={(e) =>
                          setSelectedAssigneeByEvent((prev) => ({
                            ...prev,
                            [ev.id]: e.target.value,
                          }))
                        }
                        className="hy-input grow px-2 py-1 text-[11px] rounded-lg cursor-pointer"
                      >
                        {familyMembers.map((m) => (
                          <option key={m.id} value={m.name}>
                            ارسال به: {m.name} ({m.relation})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleDispatchMemberNotification(ev)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                          sentTo ? 'hy-badge-success' : 'hy-btn-primary'
                        }`}
                      >
                        {sentTo ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>ارسال شد</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3 h-3" />
                            <span>ارسال نوتیف</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW MODE 1: VISUAL MONTHLY JALALI CALENDAR */}
      {viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
          {/* Calendar Grid (8 cols) */}
          <div className="hy-card lg:col-span-8 min-w-0 overflow-hidden p-3 sm:p-5 rounded-2xl space-y-4">
            {/* Calendar Header & Month Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--hy-border)]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="hy-icon-btn p-1.5 rounded-lg border border-[var(--hy-border)] text-[var(--hy-text-muted)] cursor-pointer"
                  title="ماه قبل"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <div className="min-w-[130px] text-center">
                  <span className="text-sm font-bold text-[var(--hy-text)] tabular-nums">
                    {PERSIAN_MONTHS[calMonth - 1]} {toPersianDigits(calYear)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="hy-icon-btn p-1.5 rounded-lg border border-[var(--hy-border)] text-[var(--hy-text-muted)] cursor-pointer"
                  title="ماه بعد"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {monthsWithEvents.length > 0 && (
                  <select
                    value={`${calYear}-${calMonth}`}
                    onChange={(e) => {
                      const [y, m] = e.target.value.split('-').map(Number);
                      if (y && m) {
                        setCalYear(y);
                        setCalMonth(m);
                        setSelectedDay(1);
                      }
                    }}
                    className="hy-input px-2.5 py-1.5 text-[11px] rounded-lg cursor-pointer"
                  >
                    <option value={`${calYear}-${calMonth}`}>
                      پرش به ماه‌های دارای سررسید...
                    </option>
                    {monthsWithEvents.map((item) => (
                      <option key={`${item.year}-${item.month}`} value={`${item.year}-${item.month}`}>
                        {PERSIAN_MONTHS[item.month - 1]} {toPersianDigits(item.year)} ({toPersianDigits(item.count)} مورد)
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={handleJumpToToday}
                  className="hy-btn-soft px-3 py-1.5 text-[11px] font-semibold rounded-lg cursor-pointer whitespace-nowrap tabular-nums"
                >
                  امروز ({today.str})
                </button>
              </div>
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--hy-text-muted)]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--hy-info)]" />
                تعمیرات و خودرو
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--hy-primary)]" />
                سرویس دوره‌ای
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--hy-success)]" />
                وظایف اعضا
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--hy-warning)]" />
                قبوض
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--hy-danger)]" />
                اقساط و فوری
              </span>
            </div>

            {/* Weekday Headers */}
            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-[var(--hy-text-muted)] pb-1 [&>*]:min-w-0">
              {PERSIAN_WEEK_DAYS_FULL.map((w, idx) => (
                <div
                  key={w}
                  className={`py-1.5 px-0.5 rounded-lg truncate border ${
                    idx === 6
                      ? 'hy-badge-danger'
                      : 'bg-[var(--hy-surface-muted)] border-[var(--hy-border)]'
                  }`}
                >
                  <span className="hidden sm:inline">{w}</span>
                  <span className="sm:hidden">{w[0]}</span>
                </div>
              ))}
            </div>

            {/* Calendar Days Grid */}
            <div className="grid grid-cols-7 gap-1.5 [&>*]:min-w-0">
              {Array.from({ length: firstWeekday }).map((_, i) => (
                <div key={`empty_${i}`} className="min-h-[60px] sm:min-h-[84px] rounded-xl bg-[var(--hy-surface-muted)]/60 border border-[var(--hy-border)]" />
              ))}

              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const dayEvents = eventsByDay[dayNum] || [];
                const dayNotes = notesByDay[dayNum] || [];
                const isToday =
                  calYear === today.year && calMonth === today.month && dayNum === today.day;
                const isSelected = dayNum === safeSelectedDay;
                const colIdx = (firstWeekday + idx) % 7;
                const isFriday = colIdx === 6;

                return (
                  <button
                    key={dayNum}
                    type="button"
                    onClick={() => setSelectedDay(dayNum)}
                    className={`min-w-0 w-full overflow-hidden min-h-[60px] sm:min-h-[84px] p-1 sm:p-1.5 rounded-xl border text-right flex flex-col justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'border-2 shadow-2xs'
                        : isToday
                          ? 'bg-[var(--hy-primary-soft)]'
                          : 'border-[var(--hy-border)] bg-[var(--hy-surface)] hover:border-[var(--hy-border-strong)]'
                    }`}
                    style={
                      isSelected
                        ? {
                            borderColor: 'var(--hy-primary)',
                            backgroundColor: 'var(--hy-primary-soft)',
                          }
                        : isToday
                          ? { borderColor: 'var(--hy-primary-soft-border)' }
                          : undefined
                    }
                  >
                    <div className="flex items-center justify-between w-full min-w-0 gap-0.5">
                      <span
                        className={`text-[11px] sm:text-xs font-bold tabular-nums w-5 h-5 sm:w-6 sm:h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isToday
                            ? 'hy-btn-primary'
                            : isFriday
                              ? 'text-[var(--hy-danger)]'
                              : 'text-[var(--hy-text)]'
                        }`}
                      >
                        {toPersianDigits(dayNum)}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {dayNotes.length > 0 && (
                          <span
                            title={`${toPersianDigits(dayNotes.length)} یادداشت`}
                            className="hy-badge-warning inline-flex items-center text-[9px] font-bold px-1 rounded tabular-nums"
                          >
                            <StickyNote className="w-2.5 h-2.5" />
                          </span>
                        )}
                        {dayEvents.length > 0 && (
                          <span className="text-[9px] sm:text-[10px] font-bold text-[var(--hy-text-muted)] tabular-nums">
                            {toPersianDigits(dayEvents.length)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Event Dots & Compact Previews */}
                    <div className="space-y-0.5 w-full min-w-0 mt-1 overflow-hidden">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <div
                          key={ev.id}
                          className={`hidden sm:flex items-center gap-1 px-1 py-0.5 rounded text-[9px] font-medium min-w-0 ${ev.badgeClass}`}
                          title={ev.title}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${ev.dotClass}`} />
                          <span className="truncate">{ev.title}</span>
                        </div>
                      ))}
                      {dayEvents.length > 2 && (
                        <div className="hidden sm:block text-[9px] text-[var(--hy-text-subtle)] font-semibold px-1 truncate tabular-nums">
                          +{toPersianDigits(dayEvents.length - 2)} مورد دیگر
                        </div>
                      )}
                      {dayEvents.length > 0 && (
                        <div className="flex sm:hidden flex-wrap gap-0.5 pt-1">
                          {dayEvents.slice(0, 4).map((ev) => (
                            <span key={ev.id} className={`w-1.5 h-1.5 rounded-full ${ev.dotClass}`} />
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Details Panel (4 cols) */}
          <div className="hy-card lg:col-span-4 p-5 rounded-2xl space-y-4 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--hy-border)]">
              <div>
                <div className="text-[11px] text-[var(--hy-text-muted)]">رویدادها و سررسیدهای روز</div>
                <h3 className="text-sm font-bold text-[var(--hy-text)] mt-0.5 tabular-nums">
                  {toPersianDigits(safeSelectedDay)} {PERSIAN_MONTHS[calMonth - 1]} {toPersianDigits(calYear)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormData({
                    title: '',
                    description: '',
                    type: 'bill',
                    dueDate: formatToPersianDateStr(calYear, calMonth, safeSelectedDay),
                    urgency: 'urgent',
                    targetModule: 'services',
                  });
                  setSyncToModule(true);
                  setSyncAmount(0);
                  setSyncVehicleId('');
                  setIsAddModalOpen(true);
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] text-[var(--hy-text)] border border-[var(--hy-border)] text-[11px] font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>افزودن</span>
              </button>
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="py-10 text-center space-y-2 grow flex flex-col items-center justify-center">
                <CalendarIcon className="w-8 h-8 text-[var(--hy-text-subtle)]" />
                <p className="text-xs font-medium text-[var(--hy-text-muted)]">
                  در این تاریخ سررسیدی ثبت نشده است.
                </p>
                {currentMonthEvents.length === 0 && monthsWithEvents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const first = monthsWithEvents[0];
                      setCalYear(first.year);
                      setCalMonth(first.month);
                      const firstInMonth = allDueEvents.find(
                        (e) => e.year === first.year && e.month === first.month
                      );
                      setSelectedDay(firstInMonth?.day || 1);
                    }}
                    className="text-[11px] font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer"
                  >
                    مشاهده اولین ماه دارای سررسید ({PERSIAN_MONTHS[monthsWithEvents[0].month - 1]}{' '}
                    {toPersianDigits(monthsWithEvents[0].year)})
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3 overflow-y-auto max-h-[460px]">
                {selectedDayEvents.map((ev) => {
                  const chosenAssignee =
                    selectedAssigneeByEvent[ev.id] ||
                    ev.defaultAssignee ||
                    familyMembers[0]?.name ||
                    '';
                  const sentTo = dispatchedEventIds[ev.id];
                  const targetLabel = TARGET_MODULE_LABELS[ev.targetModule] || 'ماژول مرتبط';

                  return (
                    <div
                      key={ev.id}
                      className="p-3.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] space-y-2.5"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span
                              className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded border mb-1 ${ev.badgeClass}`}
                            >
                              {ev.kindLabel}
                            </span>
                            <h4 className="text-xs font-bold text-[var(--hy-text)] break-words">
                              {ev.title}
                            </h4>
                            <p className="text-[11px] text-[var(--hy-text-muted)] mt-0.5 break-words">
                              {ev.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          {onAddCalendarNote && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenEventNoteBoxId((prev) => (prev === ev.id ? null : ev.id))
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-[var(--hy-surface)] border border-[var(--hy-border)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] cursor-pointer"
                            >
                              <StickyNote className="w-3 h-3" />
                              <span>یادداشت</span>
                            </button>
                          )}

                          <div className="flex items-center gap-1.5 mr-auto">
                            {(ev.kind === 'bill' || ev.kind === 'installment') && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTogglePlayDueAudio(
                                      `day_${ev.id}`,
                                      ev.kind === 'installment' ? 'installments' : 'bills',
                                      ev.sourceId
                                    )
                                  }
                                  className="hy-icon-btn p-1.5 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] cursor-pointer"
                                  style={{
                                    color:
                                      playingEventKey === `day_${ev.id}`
                                        ? 'var(--hy-primary)'
                                        : 'var(--hy-text-muted)',
                                  }}
                                  title="پخش هشدار صوتی سررسید"
                                >
                                  {playingEventKey === `day_${ev.id}` ? (
                                    <Square className="w-3 h-3" />
                                  ) : (
                                    <Volume2 className="w-3 h-3" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAudioStudioState({
                                      isOpen: true,
                                      scope: ev.kind === 'installment' ? 'installments' : 'bills',
                                      itemId: ev.sourceId || '',
                                    })
                                  }
                                  className="hy-icon-btn p-1.5 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] text-[var(--hy-text-muted)] cursor-pointer"
                                  title="ضبط یا آپلود فایل صوتی برای این سررسید"
                                >
                                  <Mic className="w-3 h-3" />
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                onNavigate(ev.targetModule, {
                                  itemId: ev.sourceId,
                                  itemTitle: ev.title,
                                  itemKind: ev.kind,
                                  dueDate: ev.dueDate,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold hy-btn-soft border border-[var(--hy-primary-soft-border)] cursor-pointer transition-colors"
                              title="رفتن به ماژول مرتبط"
                            >
                              <span>رفتن به {targetLabel}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Event-specific notes */}
                      {(() => {
                        const evNotes = selectedDayNotes.filter((n) => n.eventId === ev.id);
                        return (
                          <>
                            {evNotes.length > 0 && (
                              <div className="space-y-1.5 pt-2 border-t border-[var(--hy-border)]">
                                {evNotes.map((note) => (
                                  <div
                                    key={note.id}
                                    className="px-2.5 py-1.5 rounded-lg bg-[var(--hy-warning-soft)] border border-[var(--hy-warning-border)] text-[11px] text-[var(--hy-text)] flex items-start justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <p className="break-words leading-relaxed">{note.note}</p>
                                      <span className="text-[10px] text-[var(--hy-text-muted)]">
                                        {note.authorName}
                                      </span>
                                    </div>
                                    {onDeleteCalendarNote && (
                                      <button
                                        type="button"
                                        onClick={() => onDeleteCalendarNote(note.id)}
                                        className="p-1 text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded cursor-pointer shrink-0 transition-colors"
                                        title="حذف یادداشت"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {openEventNoteBoxId === ev.id && onAddCalendarNote && (
                              <div className="pt-2 border-t border-[var(--hy-border)] flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={eventNoteDrafts[ev.id] || ''}
                                  onChange={(e) =>
                                    setEventNoteDrafts((prev) => ({
                                      ...prev,
                                      [ev.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={`یادداشت برای «${ev.title}»...`}
                                  className="hy-input grow px-2.5 py-1.5 text-[11px] rounded-lg"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const txt = (eventNoteDrafts[ev.id] || '').trim();
                                    if (!txt) return;
                                    onAddCalendarNote({
                                      date: ev.dueDate,
                                      eventId: ev.id,
                                      eventTitle: ev.title,
                                      note: txt,
                                    });
                                    setEventNoteDrafts((prev) => ({ ...prev, [ev.id]: '' }));
                                    setOpenEventNoteBoxId(null);
                                  }}
                                  className="hy-btn-primary px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                                >
                                  ثبت
                                </button>
                              </div>
                            )}
                          </>
                        );
                      })()}

                      {isAdminOrOwner && onNotifyMember && familyMembers.length > 0 && (
                        <div className="pt-2 border-t border-[var(--hy-border)] flex items-center gap-1.5">
                          <select
                            value={chosenAssignee}
                            onChange={(e) =>
                              setSelectedAssigneeByEvent((prev) => ({
                                ...prev,
                                [ev.id]: e.target.value,
                              }))
                            }
                            className="hy-input grow px-2 py-1 text-[11px] rounded-lg cursor-pointer"
                          >
                            {familyMembers.map((m) => (
                              <option key={m.id} value={m.name}>
                                نوتیف به: {m.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleDispatchMemberNotification(ev)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0 whitespace-nowrap ${
                              sentTo ? 'hy-badge-success' : 'hy-btn-primary'
                            }`}
                          >
                            {sentTo ? 'ارسال شد ✓' : 'ارسال'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Day Notes Section (works even on empty days) */}
            {onAddCalendarNote && (
              <div className="pt-3 border-t border-[var(--hy-border)] space-y-2.5 mt-auto">
                <div className="flex items-center justify-between text-xs font-bold text-[var(--hy-text)]">
                  <span className="flex items-center gap-1.5">
                    <StickyNote className="w-3.5 h-3.5 text-[var(--hy-warning)]" />
                    <span>یادداشت‌های این روز ({toPersianDigits(selectedDayNotes.length)})</span>
                  </span>
                </div>

                {selectedDayNotes.filter((n) => !n.eventId).length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {selectedDayNotes
                      .filter((n) => !n.eventId)
                      .map((note) => (
                        <div
                          key={note.id}
                          className="p-2.5 rounded-xl bg-[var(--hy-warning-soft)] border border-[var(--hy-warning-border)] text-[11px] text-[var(--hy-text)] flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="break-words leading-relaxed">{note.note}</p>
                            <div className="text-[10px] text-[var(--hy-text-muted)]">
                              ثبت توسط {note.authorName}
                            </div>
                          </div>
                          {onDeleteCalendarNote && (
                            <button
                              type="button"
                              onClick={() => onDeleteCalendarNote(note.id)}
                              className="p-1 text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded-lg cursor-pointer shrink-0 transition-colors"
                              title="حذف یادداشت"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!dayNoteInput.trim()) return;
                    onAddCalendarNote({
                      date: selectedDateStr,
                      note: dayNoteInput.trim(),
                    });
                    setDayNoteInput('');
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={dayNoteInput}
                    onChange={(e) => setDayNoteInput(e.target.value)}
                    placeholder={`یادداشت برای ${toPersianDigits(safeSelectedDay)} ${PERSIAN_MONTHS[calMonth - 1]}...`}
                    className="hy-input grow px-3 py-1.5 text-[11px] rounded-xl"
                  />
                  <button
                    type="submit"
                    disabled={!dayNoteInput.trim()}
                    className="hy-btn-soft disabled:opacity-50 px-3 py-1.5 rounded-xl border border-[var(--hy-primary-soft-border)] text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    ثبت یادداشت
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* VIEW MODE 2: LIST VIEW */
        <div className="space-y-4">
          {/* Filter Tabs */}
          <div className="hy-segmented overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setFilterUrgency('all')}
              className={`hy-segmented-btn cursor-pointer shrink-0 ${
                filterUrgency === 'all' ? 'hy-segmented-btn-active' : ''
              }`}
            >
              همه یادآورها ({toPersianDigits(reminders.length)})
            </button>
            <button
              type="button"
              onClick={() => setFilterUrgency('urgent')}
              className={`hy-segmented-btn cursor-pointer shrink-0 ${
                filterUrgency === 'urgent' ? 'hy-segmented-btn-active text-[var(--hy-danger-text)]' : ''
              }`}
            >
              فوری و نزدیک سررسید ({toPersianDigits(urgentCount)})
            </button>
            <button
              type="button"
              onClick={() => setFilterUrgency('normal')}
              className={`hy-segmented-btn cursor-pointer shrink-0 ${
                filterUrgency === 'normal' ? 'hy-segmented-btn-active' : ''
              }`}
            >
              عادی و بلندمدت
            </button>
          </div>

          {filteredReminders.length === 0 ? (
            <div className="hy-card p-12 text-center rounded-2xl space-y-2">
              <CheckCircle className="w-10 h-10 text-[var(--hy-success)] mx-auto" />
              <h3 className="text-sm font-bold text-[var(--hy-text)]">هیچ یادآوری معوقه‌ای وجود ندارد</h3>
              <p className="text-xs text-[var(--hy-text-muted)]">
                تمام کارها، قبوض و گارانتی‌ها در وضعیت منظم و به‌روز قرار دارند.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredReminders.map((rem) => {
                const meta = TYPE_META[rem.type] || TYPE_META.task;
                const Icon = meta.icon;
                const chosenAssignee =
                  selectedAssigneeByEvent[rem.id] || familyMembers[0]?.name || '';
                const sentTo = dispatchedEventIds[rem.id];

                return (
                  <div
                    key={rem.id}
                    className={`hy-card p-5 rounded-2xl space-y-3 flex flex-col justify-between ${
                      rem.urgency === 'urgent' ? 'border-[var(--hy-warning-border)]' : ''
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className={`p-2 rounded-xl ${meta.color}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-[11px] font-semibold text-[var(--hy-text-muted)]">
                            {meta.label}
                          </span>
                        </div>

                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap ${
                            rem.urgency === 'urgent' ? 'hy-badge-danger' : 'hy-badge-neutral'
                          }`}
                        >
                          {rem.urgency === 'urgent' ? 'فوری' : 'عادی'}
                        </span>
                      </div>

                      <h3 className="text-sm font-bold text-[var(--hy-text)] leading-snug">{rem.title}</h3>

                      <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">{rem.description}</p>

                      <div className="text-[11px] text-[var(--hy-text-subtle)] flex items-center gap-1.5 pt-1 tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        <span>موعد سررسید: {toPersianDigits(rem.dueDate)}</span>
                      </div>
                    </div>

                    {isAdminOrOwner && onNotifyMember && familyMembers.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center gap-2">
                        <select
                          value={chosenAssignee}
                          onChange={(e) =>
                            setSelectedAssigneeByEvent((prev) => ({
                              ...prev,
                              [rem.id]: e.target.value,
                            }))
                          }
                          className="hy-input grow px-2 py-1 text-[11px] rounded-lg cursor-pointer"
                        >
                          {familyMembers.map((m) => (
                            <option key={m.id} value={m.name}>
                              ارسال نوتیف به: {m.name} ({m.relation})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            handleDispatchMemberNotification({
                              id: rem.id,
                              title: rem.title,
                              dueDate: rem.dueDate,
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0 whitespace-nowrap ${
                            sentTo ? 'hy-badge-success' : 'hy-btn-primary'
                          }`}
                        >
                          {sentTo ? 'ارسال شد ✓' : 'ارسال نوتیف'}
                        </button>
                      </div>
                    )}

                    <div className="pt-3 border-t border-[var(--hy-border)] flex items-center justify-between text-xs gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate(resolveReminderTargetModule(rem), {
                            itemId: rem.id,
                            itemTitle: rem.title,
                            itemKind: rem.type,
                            dueDate: rem.dueDate,
                          })
                        }
                        className="flex items-center gap-1.5 font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <span>
                          رفتن به {TARGET_MODULE_LABELS[resolveReminderTargetModule(rem)] || 'ماژول مرتبط'}
                        </span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDismissReminder(rem.id)}
                        className="hy-icon-btn px-2.5 py-1 text-[11px] text-[var(--hy-text-muted)] border border-transparent rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        انجام شد / پنهان‌سازی
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add Reminder Modal */}
      {isAddModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsAddModalOpen(false)}
          title="تنظیم یادآور یا اخطار جدید"
          description="ثبت یادآوری هوشمند و همگام‌سازی خودکار با بخش و دسته‌بندی انتخاب‌شده"
          maxWidth="md"
        >
          <form onSubmit={handleSaveReminder} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                عنوان یادآور <span className="text-[var(--hy-danger)]">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="مثال: سررسید قسط مسکن، تمدید بیمه خودرو، تعویض فیلتر..."
                value={formData.title || ''}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  نوع یادآوری
                </label>
                <select
                  value={formData.type}
                  onChange={(e) => {
                    const nextType = e.target.value as ReminderItem['type'];
                    setFormData({
                      ...formData,
                      type: nextType,
                      targetModule: REMINDER_TYPE_TO_MODULE[nextType] || 'tasks',
                    });
                  }}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
                >
                  <option value="bill">قبوض و خدمات</option>
                  <option value="installment">اقساط و وام</option>
                  <option value="vehicle">خودرو (بیمه، سرویس، معاینه)</option>
                  <option value="maintenance">سرویس و تعمیرات منزل</option>
                  <option value="warranty">انقضای گارانتی وسیله</option>
                  <option value="document">انقضای اسناد و مدارک</option>
                  <option value="shopping">خرید و موجودی کالا</option>
                  <option value="task">وظیفه خانوادگی</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  سطح اولویت
                </label>
                <select
                  value={formData.urgency}
                  onChange={(e) =>
                    setFormData({ ...formData, urgency: e.target.value as 'urgent' | 'normal' })
                  }
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
                >
                  <option value="urgent">فوری و نزدیک</option>
                  <option value="normal">عادی</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <PersianDatePicker
                  value={formData.dueDate || today.str}
                  onChange={(val) => setFormData({ ...formData, dueDate: val })}
                  label="تاریخ سررسید"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  دسته و ماژول مقصد
                </label>
                <select
                  value={formData.targetModule}
                  onChange={(e) => {
                    const nextMod = e.target.value as NavigationModule;
                    const mappedType = MODULE_TO_REMINDER_TYPE[nextMod];
                    setFormData({
                      ...formData,
                      targetModule: nextMod,
                      type: mappedType || formData.type,
                    });
                  }}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
                >
                  <option value="services">قبوض و خدمات</option>
                  <option value="installments">مدیریت اقساط</option>
                  <option value="vehicles">خودرو و دسته‌بندی ماشین</option>
                  <option value="maintenance">تعمیرات و نگهداری</option>
                  <option value="assets">اموال و گارانتی‌ها</option>
                  <option value="documents">اسناد و مدارک</option>
                  <option value="shopping">لیست خرید و انبارک</option>
                  <option value="tasks">وظایف خانواده</option>
                </select>
              </div>
            </div>

            {/* Optional Vehicle selector when vehicle category is selected */}
            {(formData.targetModule === 'vehicles' || formData.type === 'vehicle') &&
              vehicles.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                    انتخاب خودروی مرتبط (اختیاری)
                  </label>
                  <select
                    value={syncVehicleId}
                    onChange={(e) => setSyncVehicleId(e.target.value)}
                    className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
                  >
                    <option value="">— خودروی اول یا ثبت پیش‌فرض —</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.brand} {v.model || ''})
                      </option>
                    ))}
                  </select>
                </div>
              )}

            {/* Optional Amount for bill, installment, shopping, maintenance, vehicle */}
            {(['bill', 'installment', 'vehicle', 'maintenance', 'shopping'].includes(
              formData.targetModule || ''
            ) ||
              ['bill', 'installment', 'vehicle', 'maintenance', 'shopping'].includes(
                formData.type || ''
              )) && (
              <div>
                <CurrencyInput
                  label="مبلغ برآوردی / سررسید (اختیاری - برای ثبت در دسته مقصد)"
                  value={syncAmount}
                  onChange={(val) => setSyncAmount(val)}
                />
              </div>
            )}

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={syncToModule}
                onChange={(e) => setSyncToModule(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[var(--hy-primary)] cursor-pointer"
              />
              <span className="text-xs leading-relaxed text-[var(--hy-text)]">
                <strong className="font-bold">افزودن خودکار به دسته مقصد:</strong> با ثبت این
                یادآور، یک مورد متناظر در بخش «
                {TARGET_MODULE_LABELS[formData.targetModule as NavigationModule] || 'مرتبط'}» نیز
                به‌صورت خودکار ایجاد شود.
              </span>
            </label>

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                شرح و جزییات هشدار
              </label>
              <textarea
                rows={2}
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="توضیحاتی مانند شماره بیمه‌نامه، شماره قسط یا نکات کلیدی..."
                className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] rounded-xl cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer"
              >
                ثبت یادآور و همگام‌سازی
              </button>
            </div>
          </form>
        </Modal>
      )}

      <AudioAlertStudio
        isOpen={audioStudioState.isOpen}
        onClose={() => setAudioStudioState((prev) => ({ ...prev, isOpen: false }))}
        homeId={homeId}
        utilities={utilities}
        installments={installments}
        initialScope={audioStudioState.scope}
        initialItemId={audioStudioState.itemId}
        language={language}
        onConfigUpdated={(next) => setAudioConfig(next)}
      />
    </div>
  );
};
