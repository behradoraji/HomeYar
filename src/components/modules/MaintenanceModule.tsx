import React, { useEffect, useState } from 'react';
import {
  MaintenanceIssue,
  PeriodicMaintenanceSchedule,
  Asset,
  MaintenanceStatus,
  PriorityLevel,
  UserRole,
  NavigationDeepLink,
} from '../../types';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import {
  Wrench,
  Plus,
  User,
  Search,
  Edit2,
  Trash2,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { CurrencyInput } from '../common/CurrencyInput';
import { getTodayPersian } from '../../utils/persianDate';

interface MaintenanceModuleProps {
  homeId: string;
  maintenanceIssues: MaintenanceIssue[];
  schedules: PeriodicMaintenanceSchedule[];
  assets: Asset[];
  currentUserRole?: UserRole;
  focusTarget?: NavigationDeepLink | null;
  onAddIssue: (issue: Omit<MaintenanceIssue, 'id'>) => void;
  onUpdateIssue: (issue: MaintenanceIssue) => void;
  onDeleteIssue: (issueId: string) => void;
  onAddSchedule: (schedule: Omit<PeriodicMaintenanceSchedule, 'id'>) => void;
}

const STATUS_LABELS: Record<MaintenanceStatus, { label: string; colorClass: string }> = {
  reported: { label: 'گزارش شده', colorClass: 'hy-badge-neutral' },
  scheduled: { label: 'نوبت‌دهی شده', colorClass: 'hy-badge-warning' },
  in_progress: { label: 'در دست اقدام', colorClass: 'hy-badge-info' },
  completed: { label: 'تکمیل و رفع شد', colorClass: 'hy-badge-success' },
  cancelled: { label: 'لغو شده', colorClass: 'hy-badge-neutral opacity-75' },
};

const PRIORITY_LABELS: Record<PriorityLevel, { label: string; colorClass: string }> = {
  low: { label: 'پایین', colorClass: 'text-[var(--hy-text-subtle)]' },
  normal: { label: 'عادی', colorClass: 'text-[var(--hy-text-muted)]' },
  medium: { label: 'متوسط', colorClass: 'text-[var(--hy-warning-text)]' },
  high: { label: 'بالا', colorClass: 'text-[var(--hy-warning-text)] font-semibold' },
  urgent: { label: 'فوری و اضطراری', colorClass: 'text-[var(--hy-danger-text)] font-bold' },
};

export const MaintenanceModule: React.FC<MaintenanceModuleProps> = ({
  homeId,
  maintenanceIssues,
  schedules,
  assets,
  currentUserRole = 'owner',
  focusTarget,
  onAddIssue,
  onUpdateIssue,
  onDeleteIssue,
  onAddSchedule,
}) => {
  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';
  const [activeTab, setActiveTab] = useState<'issues' | 'schedules'>('issues');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Modals state
  const [isAddIssueModalOpen, setIsAddIssueModalOpen] = useState(false);
  const [editingIssue, setEditingIssue] = useState<MaintenanceIssue | null>(null);
  const [issueToDelete, setIssueToDelete] = useState<MaintenanceIssue | null>(null);
  const [isAddScheduleModalOpen, setIsAddScheduleModalOpen] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  useEffect(() => {
    if (!focusTarget || focusTarget.module !== 'maintenance') return;
    const rawId = focusTarget.itemId?.trim();
    const rawTitle = focusTarget.itemTitle?.trim().toLowerCase();

    const matchedSched =
      focusTarget.itemKind === 'schedule' || !rawId
        ? (rawId && schedules.find((s) => s.id === rawId)) ||
          (rawTitle &&
            schedules.find((s) => {
              const t = s.title.trim().toLowerCase();
              return t === rawTitle || t.includes(rawTitle) || rawTitle.includes(t);
            })) ||
          null
        : null;

    const matchedIssue =
      (rawId && maintenanceIssues.find((i) => i.id === rawId)) ||
      (rawTitle &&
        maintenanceIssues.find((i) => {
          const t = i.title.trim().toLowerCase();
          return t === rawTitle || t.includes(rawTitle) || rawTitle.includes(t);
        })) ||
      null;

    if (matchedSched && (focusTarget.itemKind === 'schedule' || !matchedIssue)) {
      setActiveTab('schedules');
      setHighlightedId(matchedSched.id);
      const t1 = window.setTimeout(() => {
        document.getElementById(`hy-maint-sched-${matchedSched.id}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 120);
      const t2 = window.setTimeout(() => setHighlightedId(null), 3600);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    if (matchedIssue) {
      setActiveTab('issues');
      setSearchTerm('');
      setStatusFilter('all');
      setHighlightedId(matchedIssue.id);
      const t1 = window.setTimeout(() => {
        document.getElementById(`hy-maint-issue-${matchedIssue.id}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }, 120);
      const t2 = window.setTimeout(() => setHighlightedId(null), 3600);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }
  }, [focusTarget, maintenanceIssues, schedules]);

  // Form State for Issue
  const [formData, setFormData] = useState<Partial<MaintenanceIssue>>({
    title: '',
    assetId: '',
    description: '',
    priority: 'medium',
    status: 'reported',
    reportedDate: getTodayPersian().str,
    scheduledDate: '',
    technicianName: '',
    technicianPhone: '',
    cost: 0,
    warrantyMonths: undefined,
    notes: '',
  });

  // Form State for Schedule
  const [scheduleData, setScheduleData] = useState<Partial<PeriodicMaintenanceSchedule>>({
    title: '',
    assetId: '',
    frequencyMonths: undefined,
    lastDoneDate: getTodayPersian().str,
    nextDueDate: '',
    instructions: '',
  });

  const handleOpenAddIssue = () => {
    setFormData({
      title: '',
      assetId: assets[0]?.id || '',
      description: '',
      priority: 'medium',
      status: 'reported',
      reportedDate: getTodayPersian().str,
      scheduledDate: '',
      technicianName: '',
      technicianPhone: '',
      cost: 0,
      warrantyMonths: undefined,
      notes: '',
    });
    setIsAddIssueModalOpen(true);
  };

  const handleOpenAddSchedule = () => {
    setScheduleData({
      title: '',
      assetId: assets[0]?.id || '',
      frequencyMonths: undefined,
      lastDoneDate: getTodayPersian().str,
      nextDueDate: '',
      instructions: '',
    });
    setIsAddScheduleModalOpen(true);
  };

  const handleOpenEditIssue = (issue: MaintenanceIssue) => {
    setEditingIssue(issue);
    setFormData(issue);
  };

  const handleIssueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title) return;

    const selectedAsset = assets.find((a) => a.id === formData.assetId);

    if (editingIssue) {
      onUpdateIssue({
        ...editingIssue,
        ...(formData as MaintenanceIssue),
        assetName: selectedAsset?.name || editingIssue.assetName,
      });
      setEditingIssue(null);
    } else {
      onAddIssue({
        homeId,
        assetId: formData.assetId || undefined,
        assetName: selectedAsset?.name || 'تأسیسات عمومی منزل',
        title: formData.title,
        description: formData.description || '',
        priority: (formData.priority as PriorityLevel) || 'medium',
        status: (formData.status as MaintenanceStatus) || 'reported',
        reportedDate: formData.reportedDate || new Date().toLocaleDateString('fa-IR'),
        scheduledDate: formData.scheduledDate || undefined,
        technicianName: formData.technicianName || undefined,
        technicianPhone: formData.technicianPhone || undefined,
        cost: Number(formData.cost) || 0,
        warrantyMonths: Number(formData.warrantyMonths) || 0,
        notes: formData.notes || undefined,
      });
      setIsAddIssueModalOpen(false);
    }
  };

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleData.title) return;

    const selectedAsset = assets.find((a) => a.id === scheduleData.assetId);

    onAddSchedule({
      homeId,
      assetId: scheduleData.assetId || undefined,
      assetName: selectedAsset?.name || 'تجهیزات عمومی',
      title: scheduleData.title,
      frequencyMonths: Number(scheduleData.frequencyMonths) || 6,
      lastDoneDate: scheduleData.lastDoneDate || '۱۴۰۳/۰۱/۰۱',
      nextDueDate: scheduleData.nextDueDate || '۱۴۰۳/۰۷/۰۱',
      instructions: scheduleData.instructions || '',
    });
    setIsAddScheduleModalOpen(false);
  };

  const filteredIssues = maintenanceIssues.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.assetName && item.assetName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (item.technicianName && item.technicianName.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus =
      statusFilter === 'all' || item.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const totalCost = maintenanceIssues.reduce((sum, item) => sum + (item.cost || 0), 0);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner & Metric */}
      <div className="hy-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span>سرویس و نگهداری خانه</span>
            <span aria-hidden="true">·</span>
            <span>{toPersianDigits(maintenanceIssues.length)} مورد ثبت شده</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            تعمیرات، عیب‌یابی و سرویس‌های دوره‌ای
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            مجموع مخارج ثبت‌شده تعمیرات: <span className="font-semibold text-[var(--hy-text)] tabular-nums">{formatCurrency(totalCost)}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTab === 'issues' ? (
            <button
              onClick={handleOpenAddIssue}
              className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer shadow-xs whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>ثبت مشکل یا خرابی جدید</span>
            </button>
          ) : isAdminOrOwner ? (
            <button
              onClick={handleOpenAddSchedule}
              className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer shadow-xs whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>تعریف سرویس دوره‌ای جدید</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Tabs (Issues vs Periodic Schedules) */}
      <div className="hy-segmented overflow-x-auto max-w-full">
        <button
          type="button"
          onClick={() => setActiveTab('issues')}
          className={`hy-segmented-btn cursor-pointer shrink-0 ${
            activeTab === 'issues' ? 'hy-segmented-btn-active' : ''
          }`}
        >
          گزارش‌های خرابی و تعمیر ({toPersianDigits(maintenanceIssues.length)})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('schedules')}
          className={`hy-segmented-btn cursor-pointer shrink-0 ${
            activeTab === 'schedules' ? 'hy-segmented-btn-active' : ''
          }`}
        >
          سرویس‌های دوره‌ای و فصلی ({toPersianDigits(schedules.length)})
        </button>
      </div>

      {activeTab === 'issues' ? (
        <>
          {/* Search and Status Filter */}
          <div className="hy-card p-4 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-[var(--hy-text-subtle)] absolute right-3 top-2.5" />
              <input
                type="text"
                placeholder="جستجوی عنوان خرابی، دستگاه یا نام سرویس‌کار..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="hy-input w-full pr-9 pl-3 py-2 text-xs rounded-xl"
              />
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <span className="text-xs text-[var(--hy-text-muted)] whitespace-nowrap">وضعیت:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="hy-input w-full md:w-auto px-3 py-2 text-xs rounded-xl cursor-pointer"
              >
                <option value="all">همه وضعیت‌ها</option>
                {Object.entries(STATUS_LABELS).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Issues List */}
          {filteredIssues.length === 0 ? (
            <div className="hy-card p-12 text-center rounded-2xl space-y-3">
              <Wrench className="w-10 h-10 text-[var(--hy-text-subtle)] mx-auto" />
              <h3 className="text-sm font-bold text-[var(--hy-text)]">هیچ مورد تعمیری ثبت نشده است</h3>
              <p className="text-xs text-[var(--hy-text-muted)] max-w-sm mx-auto">
                خوشبختانه همه دستگاه‌ها در سلامت کامل هستند یا موردی با این فیلتر وجود ندارد.
              </p>
              <button
                onClick={handleOpenAddIssue}
                className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                ثبت اولین گزارش خرابی
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredIssues.map((issue) => (
                <div
                  key={issue.id}
                  id={`hy-maint-issue-${issue.id}`}
                  className={`hy-card p-5 rounded-2xl space-y-3 flex flex-col justify-between transition-all ${
                    highlightedId === issue.id
                      ? 'ring-2 ring-[var(--hy-primary)] border-[var(--hy-primary)] bg-[var(--hy-warning-soft)]'
                      : ''
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-semibold text-[var(--hy-primary)]">
                          {issue.assetName || 'تجهیزات عمومی'}
                        </span>
                        <h3 className="text-sm font-bold text-[var(--hy-text)] leading-snug mt-0.5">
                          {issue.title}
                        </h3>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-md shrink-0 whitespace-nowrap ${
                          STATUS_LABELS[issue.status]?.colorClass || 'hy-badge-neutral'
                        }`}
                      >
                        {STATUS_LABELS[issue.status]?.label || issue.status}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                      {issue.description}
                    </p>

                    {/* Metadata items */}
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--hy-text-muted)] pt-2 border-t border-[var(--hy-border)]">
                      <div>
                        <span className="text-[var(--hy-text-subtle)]">تاریخ اعلام: </span>
                        <span className="tabular-nums">{issue.reportedDate}</span>
                      </div>
                      {issue.scheduledDate && (
                        <div>
                          <span className="text-[var(--hy-text-subtle)]">تاریخ بازدید: </span>
                          <span className="tabular-nums">{issue.scheduledDate}</span>
                        </div>
                      )}
                      <div>
                        <span className="text-[var(--hy-text-subtle)]">اولویت: </span>
                        <span className={PRIORITY_LABELS[issue.priority]?.colorClass}>
                          {PRIORITY_LABELS[issue.priority]?.label}
                        </span>
                      </div>
                      {issue.warrantyMonths ? (
                        <div>
                          <span className="text-[var(--hy-text-subtle)]">گارانتی تعمیر: </span>
                          <span className="tabular-nums">{toPersianDigits(issue.warrantyMonths)} ماه</span>
                        </div>
                      ) : null}
                    </div>

                    {/* Technician info & cost if available */}
                    {(issue.technicianName || issue.cost) && (
                      <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-between text-xs gap-2">
                        <div className="flex items-center gap-1.5 text-[var(--hy-text)] min-w-0">
                          <User className="w-3.5 h-3.5 text-[var(--hy-text-subtle)] shrink-0" />
                          <span className="truncate">{issue.technicianName || 'تعمیرکار عمومی'}</span>
                          {issue.technicianPhone && (
                            <span className="text-[var(--hy-text-subtle)] font-mono text-[11px] shrink-0">
                              ({issue.technicianPhone})
                            </span>
                          )}
                        </div>
                        {issue.cost ? (
                          <span className="font-bold text-[var(--hy-text)] tabular-nums shrink-0">
                            {formatCurrency(issue.cost)}
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {/* Actions & Status Quick Change */}
                  <div className="pt-3 border-t border-[var(--hy-border)] flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[var(--hy-text-subtle)] text-[11px]">وضعیت:</span>
                      {isAdminOrOwner ? (
                        <select
                          value={issue.status}
                          onChange={(e) =>
                            onUpdateIssue({
                              ...issue,
                              status: e.target.value as MaintenanceStatus,
                              completedDate:
                                e.target.value === 'completed'
                                  ? new Date().toLocaleDateString('fa-IR')
                                  : issue.completedDate,
                            })
                          }
                          className="hy-input px-2 py-1 text-[11px] rounded-lg cursor-pointer"
                        >
                          {Object.entries(STATUS_LABELS).map(([key, item]) => (
                            <option key={key} value={key}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[11px] font-medium text-[var(--hy-text)]">
                          {STATUS_LABELS[issue.status]?.label || issue.status}
                        </span>
                      )}
                    </div>

                    {isAdminOrOwner && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEditIssue(issue)}
                          className="hy-icon-btn p-1.5 text-[var(--hy-text-muted)] border border-transparent rounded-md cursor-pointer"
                          title="ویرایش"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setIssueToDelete(issue)}
                          className="p-1.5 text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] transition-colors rounded-md cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        /* Periodic Schedules Tab */
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {schedules.map((sched) => (
              <div
                key={sched.id}
                id={`hy-maint-sched-${sched.id}`}
                className={`hy-card p-5 rounded-2xl space-y-3 transition-all ${
                  highlightedId === sched.id
                    ? 'ring-2 ring-[var(--hy-primary)] border-[var(--hy-primary)] bg-[var(--hy-warning-soft)]'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold text-[var(--hy-primary)]">
                      {sched.assetName}
                    </span>
                    <h3 className="text-sm font-bold text-[var(--hy-text)] mt-0.5">{sched.title}</h3>
                  </div>
                  <span className="hy-badge-warning px-2 py-0.5 text-[11px] font-semibold rounded-md shrink-0 whitespace-nowrap tabular-nums">
                    هر {toPersianDigits(sched.frequencyMonths)} ماه
                  </span>
                </div>

                <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed bg-[var(--hy-surface-muted)] p-2.5 rounded-xl border border-[var(--hy-border)]">
                  {sched.instructions}
                </p>

                <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)] pt-2 border-t border-[var(--hy-border)] tabular-nums">
                  <div>
                    <span className="text-[var(--hy-text-subtle)]">آخرین اقدام: </span>
                    <span>{sched.lastDoneDate}</span>
                  </div>
                  <div>
                    <span className="text-[var(--hy-text-subtle)]">سررسید بعدی: </span>
                    <span className="font-semibold text-[var(--hy-warning-text)]">{sched.nextDueDate}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add / Edit Issue Modal */}
      {(isAddIssueModalOpen || editingIssue) && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsAddIssueModalOpen(false);
            setEditingIssue(null);
          }}
          title={editingIssue ? 'ویرایش گزارش خرابی' : 'ثبت مشکل یا خرابی جدید'}
          description="ثبت دقیق جزییات و شماره تکنسین پیگیری را برای همه اعضای خانواده آسان می‌کند."
          maxWidth="lg"
        >
          <form onSubmit={handleIssueSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                عنوان مشکل یا شرح خرابی <span className="text-[var(--hy-danger)]">*</span>
              </label>
              <input
                type="text"
                required
                onFocus={() => setFocusedField('issueTitle')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'issueTitle' ? '' : 'مثال: افت فشار بار پکیج، لرزش لباسشویی'}
                value={formData.title || ''}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  وسیله یا دستگاه مربوطه
                </label>
                <select
                  value={formData.assetId || ''}
                  onChange={(e) => setFormData({ ...formData, assetId: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl cursor-pointer"
                >
                  <option value="">تأسیسات و ساختمان عمومی</option>
                  {assets.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.name} ({asset.brand})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  اولویت اقدام
                </label>
                <select
                  value={formData.priority}
                  onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl cursor-pointer"
                >
                  <option value="low">پایین (غیرضروری)</option>
                  <option value="medium">متوسط (عادی)</option>
                  <option value="high">بالا (مهم)</option>
                  <option value="urgent">فوری و اضطراری</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                توضیحات دقیق علامت خرابی و شواهد
              </label>
              <textarea
                rows={2}
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                onFocus={() => setFocusedField('issueDesc')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'issueDesc' ? '' : 'شرح علامت خرابی یا کد خطای دستگاه'}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  نام تکنسین یا نمایندگی
                </label>
                <input
                  type="text"
                  onFocus={() => setFocusedField('techName')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'techName' ? '' : 'مثال: مهندس احمدی'}
                  value={formData.technicianName || ''}
                  onChange={(e) => setFormData({ ...formData, technicianName: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  شماره تماس تکنسین
                </label>
                <input
                  type="text"
                  dir="ltr"
                  onFocus={() => setFocusedField('techPhone')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'techPhone' ? '' : '0912...'}
                  value={formData.technicianPhone || ''}
                  onChange={(e) => setFormData({ ...formData, technicianPhone: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl text-left font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <PersianDatePicker
                  value={formData.reportedDate || ''}
                  onChange={(val) => setFormData({ ...formData, reportedDate: val })}
                  label="تاریخ اعلام خرابی"
                />
              </div>
              <div>
                <PersianDatePicker
                  value={formData.scheduledDate || ''}
                  onChange={(val) => setFormData({ ...formData, scheduledDate: val })}
                  label="تاریخ مراجعه / بازدید (اختیاری)"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <CurrencyInput
                  value={formData.cost || 0}
                  onChange={(val) => setFormData({ ...formData, cost: val })}
                  label="هزینه برآورد یا پرداختی"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  مدت گارانتی قطعه/تعمیر (ماه)
                </label>
                <input
                  type="number"
                  min="0"
                  onFocus={() => setFocusedField('warrantyMonths')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'warrantyMonths' ? '' : 'مثلاً: ۶'}
                  value={formData.warrantyMonths ?? ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      warrantyMonths:
                        e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)),
                    })
                  }
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl tabular-nums"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => {
                  setIsAddIssueModalOpen(false);
                  setEditingIssue(null);
                }}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                {editingIssue ? 'ثبت تغییرات' : 'ذخیره گزارش خرابی'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Add Periodic Schedule Modal */}
      {isAddScheduleModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsAddScheduleModalOpen(false)}
          title="تعریف برنامه سرویس دوره‌ای جدید"
          description="برنامه‌های دوره‌ای مانند شستشوی فیلتر اسپلیت یا رسوب‌زدایی پکیج را زمان‌بندی کنید."
          maxWidth="md"
        >
          <form onSubmit={handleScheduleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                عنوان سرویس دوره‌ای <span className="text-[var(--hy-danger)]">*</span>
              </label>
              <input
                type="text"
                required
                onFocus={() => setFocusedField('schedTitle')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'schedTitle' ? '' : 'مثال: شستشوی فیلتر کولر گازی'}
                value={scheduleData.title || ''}
                onChange={(e) => setScheduleData({ ...scheduleData, title: e.target.value })}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  دستگاه مرتبط
                </label>
                <select
                  value={scheduleData.assetId || ''}
                  onChange={(e) => setScheduleData({ ...scheduleData, assetId: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl cursor-pointer"
                >
                  <option value="">تأسیسات عمومی</option>
                  {assets.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  دوره تکرار (هر چند ماه)
                </label>
                <input
                  type="number"
                  min="1"
                  max="24"
                  onFocus={() => setFocusedField('schedFreq')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'schedFreq' ? '' : 'مثلاً: ۶'}
                  value={scheduleData.frequencyMonths ?? ''}
                  onChange={(e) =>
                    setScheduleData({
                      ...scheduleData,
                      frequencyMonths:
                        e.target.value === '' ? undefined : Math.max(1, Number(e.target.value)),
                    })
                  }
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <PersianDatePicker
                  value={scheduleData.lastDoneDate || ''}
                  onChange={(val) => setScheduleData({ ...scheduleData, lastDoneDate: val })}
                  label="تاریخ آخرین سرویس انجام شده"
                />
              </div>
              <div>
                <PersianDatePicker
                  value={scheduleData.nextDueDate || ''}
                  onChange={(val) => setScheduleData({ ...scheduleData, nextDueDate: val })}
                  label="تاریخ سررسید سرویس بعدی"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                دستورالعمل و نکات انجام سرویس
              </label>
              <textarea
                rows={2}
                value={scheduleData.instructions || ''}
                onChange={(e) => setScheduleData({ ...scheduleData, instructions: e.target.value })}
                onFocus={() => setFocusedField('schedInstr')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'schedInstr' ? '' : 'شرح مراحل کار و نکات ایمنی'}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setIsAddScheduleModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                ذخیره برنامه دوره‌ای
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirmation */}
      {issueToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setIssueToDelete(null)}
          onConfirm={() => {
            onDeleteIssue(issueToDelete.id);
            setIssueToDelete(null);
          }}
          title="حذف گزارش خرابی"
          message={`آیا از حذف گزارش «${issueToDelete.title}» اطمینان دارید؟`}
        />
      )}
    </div>
  );
};
