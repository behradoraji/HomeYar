import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  UtilityService,
  TaskItem,
  PeriodicMaintenanceSchedule,
  MaintenanceIssue,
  InstallmentPlan,
  Vehicle,
  ReminderItem,
  CalendarNote,
  NavigationModule,
  NavigationDeepLink,
  AppLanguage,
} from '../../types';
import { REMINDER_TYPE_TO_MODULE } from '../../services/storageService';
import {
  PERSIAN_MONTHS,
  PERSIAN_WEEK_DAYS_FULL,
  getDaysInPersianMonth,
  getPersianMonthFirstWeekday,
  getTodayPersian,
  parsePersianDate,
  formatToPersianDateStr,
  jalaliToJulianDay,
  addPersianMonths,
} from '../../utils/persianDate';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import {
  Calendar as CalendarIcon,
  ChevronRight,
  ChevronLeft,
  Zap,
  CheckCircle2,
  Wrench,
  Clock,
  ArrowLeft,
  RefreshCw,
  Lock,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { canUserCompleteTask } from '../../utils/notifications';

type CalendarCategoryFilter = 'all' | 'bill' | 'task' | 'service';

interface DashboardCalendarEvent {
  id: string;
  sourceId: string;
  category: 'bill' | 'task' | 'service';
  categoryLabel: string;
  title: string;
  subtitle: string;
  meta?: string;
  amount?: number;
  dueDate: string;
  year: number;
  month: number;
  day: number;
  isCompleted?: boolean;
  canCompleteTask?: boolean;
  isUrgent?: boolean;
  targetModule: NavigationModule;
  dotClass: string;
  badgeClass: string;
}

interface DashboardCalendarProps {
  utilities: UtilityService[];
  tasks: TaskItem[];
  schedules: PeriodicMaintenanceSchedule[];
  maintenanceIssues: MaintenanceIssue[];
  installments?: InstallmentPlan[];
  vehicles?: Vehicle[];
  reminders?: ReminderItem[];
  calendarNotes?: CalendarNote[];
  currentMemberId?: string;
  currentUserName?: string;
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
  language?: AppLanguage;
}

export const DashboardCalendar: React.FC<DashboardCalendarProps> = ({
  utilities,
  tasks,
  schedules,
  maintenanceIssues,
  installments = [],
  vehicles = [],
  reminders = [],
  calendarNotes = [],
  currentMemberId,
  currentUserName,
  onNavigate,
  onToggleTask,
  onToggleUtility,
  onAddCalendarNote,
  onDeleteCalendarNote,
  language = 'fa',
}) => {
  const isEn = language === 'en';
  const prefersReducedMotion = useReducedMotion();
  const today = useMemo(() => getTodayPersian(), []);
  const [activeFilter, setActiveFilter] = useState<CalendarCategoryFilter>('all');
  const [dayNoteInput, setDayNoteInput] = useState('');
  const [eventNoteDrafts, setEventNoteDrafts] = useState<Record<string, string>>({});
  const [openEventNoteBoxId, setOpenEventNoteBoxId] = useState<string | null>(null);
  const [completingTaskIds, setCompletingTaskIds] = useState<Record<string, boolean>>({});
  const timersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const handleAnimatedCalendarTaskToggle = (taskId: string) => {
    if (completingTaskIds[taskId]) return;
    if (prefersReducedMotion) {
      onToggleTask(taskId);
      return;
    }
    setCompletingTaskIds((prev) => ({ ...prev, [taskId]: true }));
    timersRef.current[taskId] = window.setTimeout(() => {
      onToggleTask(taskId);
      setCompletingTaskIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
      delete timersRef.current[taskId];
    }, 320);
  };

  // Collect all bills, tasks, and periodic services / maintenance events
  const allEvents = useMemo<DashboardCalendarEvent[]>(() => {
    const list: DashboardCalendarEvent[] = [];

    utilities.forEach((u) => {
      if (!u.dueDate) return;
      const p = parsePersianDate(u.dueDate);
      const isPaid = u.paymentStatus === 'paid';
      list.push({
        id: `dash_bill_${u.id}`,
        sourceId: u.id,
        category: 'bill',
        categoryLabel: isPaid ? 'قبض (پرداخت‌شده)' : 'قبض خدماتی',
        title: u.title,
        subtitle: `${u.provider} · دوره ${u.period}`,
        amount: u.billAmount,
        dueDate: u.dueDate,
        ...p,
        isCompleted: isPaid,
        isUrgent: !isPaid,
        targetModule: 'services',
        dotClass: isPaid ? 'bg-[var(--hy-text-subtle)]' : 'bg-[var(--hy-warning)]',
        badgeClass: isPaid ? 'hy-badge-neutral' : 'hy-badge-warning',
      });
    });

    tasks.forEach((t) => {
      if (!t.dueDate) return;
      const p = parsePersianDate(t.dueDate);
      list.push({
        id: `dash_task_${t.id}`,
        sourceId: t.id,
        category: 'task',
        categoryLabel: t.isCompleted ? 'وظیفه (انجام‌شده)' : 'وظیفه خانواده',
        title: t.title,
        subtitle: `مسئول: ${t.assignedToMemberName}${t.category ? ` · ${t.category}` : ''}`,
        dueDate: t.dueDate,
        ...p,
        isCompleted: t.isCompleted,
        canCompleteTask: canUserCompleteTask(t, {
          memberId: currentMemberId,
          userName: currentUserName,
        }),
        isUrgent: !t.isCompleted && (t.priority === 'high' || t.priority === 'urgent'),
        targetModule: 'tasks',
        dotClass: t.isCompleted ? 'bg-[var(--hy-text-subtle)]' : 'bg-[var(--hy-success)]',
        badgeClass: t.isCompleted ? 'hy-badge-neutral' : 'hy-badge-success',
      });
    });

    schedules.forEach((s) => {
      if (!s.nextDueDate) return;
      const p = parsePersianDate(s.nextDueDate);
      list.push({
        id: `dash_sched_${s.id}`,
        sourceId: s.id,
        category: 'service',
        categoryLabel: 'سرویس دوره‌ای',
        title: s.title,
        subtitle: `تجهیز: ${s.assetName} · هر ${toPersianDigits(s.frequencyMonths)} ماه`,
        meta: s.instructions,
        dueDate: s.nextDueDate,
        ...p,
        isCompleted: false,
        isUrgent: false,
        targetModule: 'maintenance',
        dotClass: 'bg-[var(--hy-primary)]',
        badgeClass: 'hy-badge-primary',
      });
    });

    maintenanceIssues
      .filter((m) => m.status !== 'completed' && m.status !== 'cancelled')
      .forEach((m) => {
        const dStr = m.scheduledDate || m.reportedDate;
        if (!dStr) return;
        const p = parsePersianDate(dStr);
        list.push({
          id: `dash_maint_${m.id}`,
          sourceId: m.id,
          category: 'service',
          categoryLabel: 'تعمیر و نگهداری',
          title: m.title,
          subtitle: `${m.assetName || 'تأسیسات خانه'}${m.technicianName ? ` · ${m.technicianName}` : ''}`,
          amount: m.cost,
          dueDate: dStr,
          ...p,
          isCompleted: false,
          isUrgent: m.priority === 'high' || m.priority === 'urgent',
          targetModule: 'maintenance',
          dotClass: 'bg-[var(--hy-info)]',
          badgeClass: 'hy-badge-info',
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

        list.push({
          id: `dash_inst_${inst.id}_${k + 1}`,
          sourceId: inst.id,
          category: 'bill',
          categoryLabel: isPaidMonth
            ? 'قسط (پرداخت‌شده)'
            : isNextPendingMonth
              ? 'قسط پیش‌رو'
              : 'قسط ماهانه',
          title: `قسط ${toPersianDigits(k + 1)} از ${toPersianDigits(totalCount)}: ${inst.title}`,
          subtitle: `${inst.lenderName || 'تسهیلات'}${isPaidMonth ? ' · تسویه‌شده' : ''}`,
          amount: inst.installmentAmount,
          dueDate: instDate,
          ...p,
          isCompleted: isPaidMonth,
          isUrgent: isNextPendingMonth,
          targetModule: 'installments',
          dotClass: isPaidMonth
            ? 'bg-[var(--hy-success)]'
            : isNextPendingMonth
              ? 'bg-[var(--hy-danger)]'
              : 'bg-[var(--hy-warning)]',
          badgeClass: isPaidMonth
            ? 'hy-badge-success'
            : isNextPendingMonth
              ? 'hy-badge-danger'
              : 'hy-badge-warning',
        });
      }
    });

    vehicles.forEach((v) => {
      [
        { label: 'بیمه شخص ثالث خودرو', date: v.thirdPartyInsuranceExpiry },
        { label: 'بیمه بدنه خودرو', date: v.bodyInsuranceExpiry },
        { label: 'معاینه فنی خودرو', date: v.technicalInspectionExpiry },
        { label: 'سرویس دوره‌ای خودرو', date: v.nextServiceDate },
      ].forEach((entry, idx) => {
        if (!entry.date) return;
        const p = parsePersianDate(entry.date);
        list.push({
          id: `dash_veh_${v.id}_${idx}`,
          sourceId: v.id,
          category: 'service',
          categoryLabel: 'خودرو',
          title: `${entry.label}: ${v.name}`,
          subtitle: v.plateNumber ? `پلاک ${v.plateNumber}` : `${v.brand} ${v.model || ''}`.trim(),
          dueDate: entry.date,
          ...p,
          isCompleted: false,
          isUrgent: false,
          targetModule: 'vehicles',
          dotClass: 'bg-[var(--hy-info)]',
          badgeClass: 'hy-badge-info',
        });
      });
    });

    const syncedKeys = new Set(
      list.map((ev) => `${ev.title.trim().toLowerCase()}|${ev.year}-${ev.month}-${ev.day}|${ev.targetModule}`)
    );

    reminders.forEach((r) => {
      if (!r.dueDate) return;
      const p = parsePersianDate(r.dueDate);
      const resolvedTarget: NavigationModule =
        r.targetModule === 'finance'
          ? 'finance'
          : REMINDER_TYPE_TO_MODULE[r.type] || (r.targetModule as NavigationModule) || 'tasks';
      const dedupKey = `${r.title.trim().toLowerCase()}|${p.year}-${p.month}-${p.day}|${resolvedTarget}`;
      if (syncedKeys.has(dedupKey)) return;

      const cat: DashboardCalendarEvent['category'] =
        resolvedTarget === 'services' || resolvedTarget === 'installments' || resolvedTarget === 'finance'
          ? 'bill'
          : resolvedTarget === 'tasks' || resolvedTarget === 'shopping'
            ? 'task'
            : 'service';

      list.push({
        id: `dash_rem_${r.id}`,
        sourceId: r.id,
        category: cat,
        categoryLabel: 'یادآور',
        title: r.title,
        subtitle: r.description || 'یادآور ثبت‌شده',
        dueDate: r.dueDate,
        ...p,
        isCompleted: false,
        isUrgent: r.urgency === 'urgent',
        targetModule: resolvedTarget,
        dotClass: r.urgency === 'urgent' ? 'bg-[var(--hy-danger)]' : 'bg-[var(--hy-primary)]',
        badgeClass: r.urgency === 'urgent' ? 'hy-badge-danger' : 'hy-badge-primary',
      });
    });

    return list;
  }, [
    utilities,
    tasks,
    schedules,
    maintenanceIssues,
    installments,
    vehicles,
    reminders,
    currentMemberId,
    currentUserName,
    today.str,
  ]);

  const filteredEvents = useMemo(() => {
    if (activeFilter === 'all') return allEvents;
    return allEvents.filter((ev) => ev.category === activeFilter);
  }, [allEvents, activeFilter]);

  // Smart initial calendar month: current month if it has events, otherwise earliest month with pending events
  const initialFocus = useMemo(() => {
    const todayMonthEvents = allEvents.filter(
      (ev) => ev.year === today.year && ev.month === today.month
    );
    if (todayMonthEvents.length > 0 || allEvents.length === 0) {
      return { year: today.year, month: today.month, day: today.day };
    }
    const sorted = [...allEvents].sort((a, b) => {
      const aActive = a.isCompleted ? 1 : 0;
      const bActive = b.isCompleted ? 1 : 0;
      if (aActive !== bActive) return aActive - bActive;
      return a.year * 10000 + a.month * 100 + a.day - (b.year * 10000 + b.month * 100 + b.day);
    });
    return { year: sorted[0].year, month: sorted[0].month, day: sorted[0].day };
  }, []);

  const [calYear, setCalYear] = useState(initialFocus.year);
  const [calMonth, setCalMonth] = useState(initialFocus.month);
  const [selectedDay, setSelectedDay] = useState(initialFocus.day);

  const daysInMonth = getDaysInPersianMonth(calMonth - 1, calYear);
  const firstWeekday = getPersianMonthFirstWeekday(calYear, calMonth);
  const safeSelectedDay = Math.min(selectedDay, daysInMonth);

  const monthEvents = useMemo(
    () => filteredEvents.filter((ev) => ev.year === calYear && ev.month === calMonth),
    [filteredEvents, calYear, calMonth]
  );

  const eventsByDay = useMemo(() => {
    const map: Record<number, DashboardCalendarEvent[]> = {};
    monthEvents.forEach((ev) => {
      if (!map[ev.day]) map[ev.day] = [];
      map[ev.day].push(ev);
    });
    return map;
  }, [monthEvents]);

  const monthsWithEvents = useMemo(() => {
    const map = new Map<string, { year: number; month: number; count: number; firstDay: number }>();
    filteredEvents.forEach((ev) => {
      const key = `${ev.year}-${ev.month}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { year: ev.year, month: ev.month, count: 1, firstDay: ev.day });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => a.year * 100 + a.month - (b.year * 100 + b.month)
    );
  }, [filteredEvents]);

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

  const selectedDateStr = formatToPersianDateStr(calYear, calMonth, safeSelectedDay);
  const selectedDayEvents = eventsByDay[safeSelectedDay] || [];
  const selectedDayNotes = notesByDay[safeSelectedDay] || [];

  // Weekday label for selected day
  const selectedWeekdayName = useMemo(() => {
    const jdn = jalaliToJulianDay(calYear, calMonth, safeSelectedDay);
    const dow = (jdn + 2) % 7;
    return PERSIAN_WEEK_DAYS_FULL[dow] || '';
  }, [calYear, calMonth, safeSelectedDay]);

  // Month category counts (unfiltered for current month)
  const currentMonthRawCounts = useMemo(() => {
    const raw = allEvents.filter((ev) => ev.year === calYear && ev.month === calMonth);
    return {
      all: raw.length,
      bill: raw.filter((e) => e.category === 'bill').length,
      task: raw.filter((e) => e.category === 'task').length,
      service: raw.filter((e) => e.category === 'service').length,
    };
  }, [allEvents, calYear, calMonth]);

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

  const handleJumpToday = () => {
    setCalYear(today.year);
    setCalMonth(today.month);
    setSelectedDay(today.day);
  };

  return (
    <section className="hy-card rounded-2xl overflow-hidden">
      {/* Header Bar */}
      <div className="p-4 sm:p-5 border-b border-[var(--hy-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl hy-btn-soft flex items-center justify-center shrink-0">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[var(--hy-text)]">
              {isEn ? 'Household Due-Date Calendar' : 'تقویم یکپارچه سررسیدهای خانه'}
            </h3>
            <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
              {isEn
                ? 'Bills, tasks, installments, and periodic services — select any day for details'
                : 'نمایش موعد قبوض، اقساط، وظایف اعضا و سرویس‌های دوره‌ای در یک نگاه'}
            </p>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="hy-segmented flex-wrap text-[11px] font-semibold">
          {(
            [
              { id: 'all', label: isEn ? 'All' : 'همه', count: currentMonthRawCounts.all },
              { id: 'bill', label: isEn ? 'Bills & Loans' : 'قبوض و اقساط', count: currentMonthRawCounts.bill },
              { id: 'task', label: isEn ? 'Tasks' : 'وظایف', count: currentMonthRawCounts.task },
              { id: 'service', label: isEn ? 'Services' : 'سرویس‌ها', count: currentMonthRawCounts.service },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`hy-segmented-btn cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                activeFilter === tab.id ? 'hy-segmented-btn-active' : ''
              }`}
            >
              <span>{tab.label}</span>
              <span className="text-[10px] opacity-75 tabular-nums">
                {toPersianDigits(tab.count, language)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Calendar Grid + Selected Day Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-[var(--hy-border)] min-w-0">
        {/* Left/Right (RTL Right): Calendar Grid (7 cols) */}
        <div className="lg:col-span-7 p-3 sm:p-5 space-y-3 min-w-0 overflow-hidden">
          {/* Month Navigation Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="hy-icon-btn p-1.5 rounded-lg border border-[var(--hy-border)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] hover:bg-[var(--hy-surface-muted)] cursor-pointer"
                title={isEn ? 'Previous month' : 'ماه قبل'}
              >
                <ChevronRight className={`w-4 h-4 ${isEn ? 'rotate-180' : ''}`} />
              </button>
              <div className="min-w-[115px] text-center text-sm font-bold text-[var(--hy-text)] tabular-nums">
                {PERSIAN_MONTHS[calMonth - 1]} {toPersianDigits(calYear, language)}
              </div>
              <button
                type="button"
                onClick={handleNextMonth}
                className="hy-icon-btn p-1.5 rounded-lg border border-[var(--hy-border)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] hover:bg-[var(--hy-surface-muted)] cursor-pointer"
                title={isEn ? 'Next month' : 'ماه بعد'}
              >
                <ChevronLeft className={`w-4 h-4 ${isEn ? 'rotate-180' : ''}`} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {monthsWithEvents.length > 0 && (
                <select
                  value={`${calYear}-${calMonth}`}
                  onChange={(e) => {
                    const [y, m] = e.target.value.split('-').map(Number);
                    const found = monthsWithEvents.find((x) => x.year === y && x.month === m);
                    if (y && m) {
                      setCalYear(y);
                      setCalMonth(m);
                      setSelectedDay(found?.firstDay || 1);
                    }
                  }}
                  className="hy-input px-2.5 py-1.5 rounded-lg cursor-pointer max-w-[190px]"
                >
                  <option value={`${calYear}-${calMonth}`}>
                    {isEn ? 'Jump to month...' : 'پرش به ماه دارای سررسید...'}
                  </option>
                  {monthsWithEvents.map((m) => (
                    <option key={`${m.year}-${m.month}`} value={`${m.year}-${m.month}`}>
                      {PERSIAN_MONTHS[m.month - 1]} {toPersianDigits(m.year, language)} ({toPersianDigits(m.count, language)})
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={handleJumpToday}
                className="hy-btn-soft px-2.5 py-1.5 font-semibold rounded-lg cursor-pointer whitespace-nowrap"
              >
                {isEn ? 'Today' : 'امروز'}
              </button>
            </div>
          </div>

          {/* Color Legend */}
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--hy-text-muted)]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[var(--hy-warning)]" />
              {isEn ? 'Bills / Loans' : 'قبوض و اقساط'}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[var(--hy-success)]" />
              {isEn ? 'Tasks' : 'وظایف'}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[var(--hy-primary)]" />
              {isEn ? 'Services & Repairs' : 'سرویس دوره‌ای / تعمیرات'}
            </span>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold text-[var(--hy-text-muted)] [&>*]:min-w-0">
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

          {/* Calendar Month Grid */}
          <div className="grid grid-cols-7 gap-1.5 [&>*]:min-w-0">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div
                key={`dash_empty_${i}`}
                className="min-h-[54px] sm:min-h-[68px] rounded-xl bg-[var(--hy-surface-muted)]/60 border border-[var(--hy-border)]"
              />
            ))}

            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dayEvents = eventsByDay[dayNum] || [];
              const dayNotes = notesByDay[dayNum] || [];
              const isToday =
                calYear === today.year && calMonth === today.month && dayNum === today.day;
              const isSelected = dayNum === safeSelectedDay;
              const isFriday = (firstWeekday + idx) % 7 === 6;

              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => setSelectedDay(dayNum)}
                  className={`min-w-0 w-full overflow-hidden min-h-[54px] sm:min-h-[68px] p-1 sm:p-1.5 rounded-xl border text-right flex flex-col justify-between transition-all cursor-pointer ${
                    isSelected
                      ? 'border-2 border-[var(--hy-primary)] bg-[var(--hy-primary-soft)] shadow-2xs'
                      : isToday
                        ? 'border-[var(--hy-primary)] bg-[var(--hy-primary-soft)]/50'
                        : dayEvents.length > 0
                          ? 'border-[var(--hy-border-strong)] bg-[var(--hy-surface)] hover:border-[var(--hy-primary)] shadow-2xs'
                          : 'border-[var(--hy-border)] bg-[var(--hy-surface)] hover:border-[var(--hy-border-strong)]'
                  }`}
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
                    <div className="flex items-center gap-0.5 shrink-0">
                      {dayNotes.length > 0 && (
                        <span
                          title={`${toPersianDigits(dayNotes.length)} یادداشت`}
                          className="inline-flex items-center text-[9px] font-bold px-1 py-0.5 rounded hy-badge-warning"
                        >
                          <StickyNote className="w-2.5 h-2.5" />
                        </span>
                      )}
                      {dayEvents.length > 0 && (
                        <span className="text-[9px] font-bold px-1 rounded bg-[var(--hy-surface-muted)] text-[var(--hy-text)] tabular-nums">
                          {toPersianDigits(dayEvents.length)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Category Dots & Compact Preview */}
                  <div className="w-full min-w-0 space-y-0.5 mt-1 overflow-hidden">
                    {dayEvents.slice(0, 1).map((ev) => (
                      <div
                        key={ev.id}
                        className={`hidden sm:flex items-center gap-1 px-1 py-0.5 rounded text-[9px] font-medium min-w-0 ${ev.badgeClass}`}
                        title={ev.title}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${ev.dotClass}`} />
                        <span className="truncate">{ev.title}</span>
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-0.5 sm:hidden pt-0.5">
                      {dayEvents.slice(0, 4).map((ev) => (
                        <span
                          key={ev.id}
                          className={`w-1.5 h-1.5 rounded-full ${ev.dotClass}`}
                        />
                      ))}
                    </div>
                    {dayEvents.length > 1 && (
                      <div className="hidden sm:flex items-center gap-1 px-0.5">
                        {dayEvents.slice(1, 4).map((ev) => (
                          <span
                            key={ev.id}
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${ev.dotClass}`}
                          />
                        ))}
                        <span className="text-[9px] text-[var(--hy-text-subtle)] font-medium truncate">
                          +{toPersianDigits(dayEvents.length - 1)}
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date Detail Panel (5 cols) */}
        <div className="lg:col-span-5 p-4 sm:p-5 bg-[var(--hy-surface-muted)] flex flex-col justify-between min-w-0">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--hy-border)]">
              <div>
                <div className="text-[11px] text-[var(--hy-text-muted)]">جزئیات سررسیدهای تاریخ انتخاب‌شده</div>
                <h4 className="text-sm font-bold text-[var(--hy-text)] mt-0.5">
                  {selectedWeekdayName} {toPersianDigits(safeSelectedDay)} {PERSIAN_MONTHS[calMonth - 1]}{' '}
                  {toPersianDigits(calYear)}
                </h4>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] text-[var(--hy-text)] tabular-nums">
                {toPersianDigits(selectedDayEvents.length)} مورد
              </span>
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2.5 bg-[var(--hy-surface)] rounded-xl border border-[var(--hy-border)]">
                <Clock className="w-8 h-8 text-[var(--hy-text-subtle)] mx-auto" />
                <p className="text-xs font-semibold text-[var(--hy-text)]">
                  در این تاریخ قبض، وظیفه یا سرویس دوره‌ای ثبت نشده است.
                </p>
                <p className="text-[11px] text-[var(--hy-text-subtle)]">
                  روی روزهای دارای نشانگر کلیک کنید یا از کلیدهای زیر به نزدیک‌ترین سررسید بروید.
                </p>
                {monthEvents.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSelectedDay(monthEvents[0].day)}
                    className="hy-btn-soft inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--hy-primary-soft-border)] text-[11px] font-semibold cursor-pointer"
                  >
                    <span>رفتن به {toPersianDigits(monthEvents[0].day)} {PERSIAN_MONTHS[calMonth - 1]}</span>
                  </button>
                ) : (
                  monthsWithEvents.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const first = monthsWithEvents[0];
                        setCalYear(first.year);
                        setCalMonth(first.month);
                        setSelectedDay(first.firstDay);
                      }}
                      className="hy-btn-soft inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--hy-primary-soft-border)] text-[11px] font-semibold cursor-pointer"
                    >
                      <span>
                        مشاهده اولین ماه دارای سررسید ({PERSIAN_MONTHS[monthsWithEvents[0].month - 1]}{' '}
                        {toPersianDigits(monthsWithEvents[0].year)})
                      </span>
                    </button>
                  )
                )}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pl-0.5">
                {selectedDayEvents.map((ev) => {
                  const isCompleting =
                    ev.category === 'task' && Boolean(completingTaskIds[ev.sourceId]);
                  const showDone = ev.isCompleted || isCompleting;
                  return (
                  <motion.div
                    key={ev.id}
                    layout={!prefersReducedMotion}
                    animate={
                      isCompleting && !prefersReducedMotion
                        ? { scale: [1, 0.985, 1] }
                        : undefined
                    }
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className={`p-3.5 rounded-xl border shadow-2xs space-y-2 transition-colors duration-200 ${
                      isCompleting
                        ? 'bg-[var(--hy-success-soft)]/70 border-[var(--hy-success-border)]'
                        : 'bg-[var(--hy-surface)] border-[var(--hy-border)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md border ${ev.badgeClass}`}
                          >
                            {ev.category === 'bill' && <Zap className="w-3 h-3" />}
                            {ev.category === 'task' && <CheckCircle2 className="w-3 h-3" />}
                            {ev.category === 'service' && <RefreshCw className="w-3 h-3" />}
                            <span>{ev.categoryLabel}</span>
                          </span>
                          {ev.amount !== undefined && ev.amount > 0 && (
                            <span className="text-[11px] font-bold text-[var(--hy-text)] tabular-nums">
                              {formatCurrency(ev.amount)}
                            </span>
                          )}
                        </div>
                        <h5
                          className={`text-xs font-bold leading-snug transition-colors duration-200 ${
                            showDone ? 'line-through text-[var(--hy-text-subtle)]' : 'text-[var(--hy-text)]'
                          }`}
                        >
                          {ev.title}
                        </h5>
                        <p className="text-[11px] text-[var(--hy-text-muted)]">{ev.subtitle}</p>
                        {ev.meta && (
                          <p className="text-[10px] text-[var(--hy-text-subtle)] line-clamp-2">{ev.meta}</p>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[var(--hy-border)] flex items-center justify-between gap-2 text-[11px]">
                      {ev.category === 'bill' && ev.targetModule === 'services' && (
                        <button
                          type="button"
                          onClick={() => onToggleUtility(ev.sourceId)}
                          className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors ${
                            ev.isCompleted ? 'hy-badge-success' : 'hy-btn-primary'
                          }`}
                        >
                          {ev.isCompleted ? 'پرداخت‌شده ✓' : 'ثبت پرداخت'}
                        </button>
                      )}

                      {ev.category === 'task' && (
                        ev.isCompleted ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hy-badge-success font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>انجام‌شده ✓</span>
                          </span>
                        ) : isCompleting ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hy-badge-success font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>تکمیل شد ✓</span>
                          </span>
                        ) : ev.canCompleteTask !== false ? (
                          <button
                            type="button"
                            onClick={() => handleAnimatedCalendarTaskToggle(ev.sourceId)}
                            className="hy-btn-primary inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold cursor-pointer transition-colors"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>انجام شد</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] font-medium">
                            <Lock className="w-3 h-3" />
                            <span>محول‌شده به دیگری</span>
                          </span>
                        )
                      )}

                      {ev.category === 'service' && (
                        <span className="inline-flex items-center gap-1 text-[var(--hy-primary)] font-medium">
                          <Wrench className="w-3 h-3" />
                          <span>نیازمند بررسی/سرویس</span>
                        </span>
                      )}

                      <div className="flex items-center gap-2 mr-auto">
                        {onAddCalendarNote && (
                          <button
                            type="button"
                            onClick={() =>
                              setOpenEventNoteBoxId((prev) => (prev === ev.id ? null : ev.id))
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] text-[10px] font-semibold cursor-pointer"
                          >
                            <StickyNote className="w-3 h-3" />
                            <span>یادداشت</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(ev.targetModule, {
                              itemId: ev.sourceId,
                              itemTitle: ev.title,
                              itemKind:
                                ev.targetModule === 'installments'
                                  ? 'installment'
                                  : ev.targetModule === 'vehicles'
                                    ? 'vehicle'
                                    : ev.category,
                              dueDate: ev.dueDate,
                            })
                          }
                          className="flex items-center gap-1 text-[var(--hy-primary)] hover:underline font-semibold cursor-pointer"
                        >
                          <span>مشاهده بخش مرتبط</span>
                          <ArrowLeft className={`w-3 h-3 ${isEn ? 'rotate-180' : ''}`} />
                        </button>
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
                                  className="px-2.5 py-1.5 rounded-lg hy-alert-warning text-[11px] flex items-start justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <p className="break-words leading-relaxed">{note.note}</p>
                                    <span className="text-[10px] opacity-80">
                                      {note.authorName}
                                    </span>
                                  </div>
                                  {onDeleteCalendarNote && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteCalendarNote(note.id)}
                                      className="p-1 text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded cursor-pointer shrink-0"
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
                                className="hy-input grow px-2.5 py-1 text-[11px] rounded-lg"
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
                                className="hy-btn-primary px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                              >
                                ثبت
                              </button>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </motion.div>
                  );
                })}
              </div>
            )}

            {/* Day Notes Box */}
            {onAddCalendarNote && (
              <div className="pt-3 border-t border-[var(--hy-border)] space-y-2">
                <div className="text-[11px] font-bold text-[var(--hy-text)] flex items-center gap-1.5">
                  <StickyNote className="w-3.5 h-3.5 text-[var(--hy-warning)]" />
                  <span>یادداشت‌های این روز ({toPersianDigits(selectedDayNotes.length)})</span>
                </div>

                {selectedDayNotes.filter((n) => !n.eventId).length > 0 && (
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {selectedDayNotes
                      .filter((n) => !n.eventId)
                      .map((note) => (
                        <div
                          key={note.id}
                          className="p-2 rounded-lg hy-alert-warning text-[11px] flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="break-words leading-relaxed">{note.note}</p>
                            <span className="text-[10px] opacity-80">{note.authorName}</span>
                          </div>
                          {onDeleteCalendarNote && (
                            <button
                              type="button"
                              onClick={() => onDeleteCalendarNote(note.id)}
                              className="p-1 text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded cursor-pointer shrink-0"
                              title="حذف یادداشت"
                            >
                              <Trash2 className="w-3 h-3" />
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
                    className="hy-input grow px-2.5 py-1.5 text-[11px] rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={!dayNoteInput.trim()}
                    className="hy-btn-soft disabled:opacity-50 px-2.5 py-1.5 rounded-lg border border-[var(--hy-primary-soft-border)] text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    ثبت یادداشت
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Footer quick link to full Reminders calendar */}
          <div className="pt-3 mt-3 border-t border-[var(--hy-border)] flex items-center justify-between text-[11px] text-[var(--hy-text-muted)]">
            <span>مجموع سررسیدهای این ماه: {toPersianDigits(monthEvents.length)} مورد</span>
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="text-[var(--hy-primary)] hover:underline font-semibold cursor-pointer flex items-center gap-1"
            >
              <span>تقویم کامل یادآورها</span>
              <ArrowLeft className={`w-3 h-3 ${isEn ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
