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
  Clock,
  CheckCircle,
  AlertTriangle,
  Phone,
  User,
  Calendar,
  RotateCw,
  Search,
  Filter,
  Edit2,
  Trash2,
  DollarSign,
  ShieldCheck,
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
  reported: { label: 'گزارش شده', colorClass: 'bg-stone-100 text-stone-700' },
  scheduled: { label: 'نوبت‌دهی شده', colorClass: 'bg-amber-100 text-amber-800' },
  in_progress: { label: 'در دست اقدام', colorClass: 'bg-blue-100 text-blue-800' },
  completed: { label: 'تکمیل و رفع شد', colorClass: 'bg-emerald-100 text-emerald-800' },
  cancelled: { label: 'لغو شده', colorClass: 'bg-stone-100 text-stone-400' },
};

const PRIORITY_LABELS: Record<PriorityLevel, { label: string; colorClass: string }> = {
  low: { label: 'پایین', colorClass: 'text-stone-500' },
  normal: { label: 'عادی', colorClass: 'text-stone-600' },
  medium: { label: 'متوسط', colorClass: 'text-amber-700' },
  high: { label: 'بالا', colorClass: 'text-orange-700 font-semibold' },
  urgent: { label: 'فوری و اضطراری', colorClass: 'text-rose-700 font-bold' },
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

        <div className="flex items-center gap-2">
          {activeTab === 'issues' ? (
            <button
              onClick={handleOpenAddIssue}
              className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>ثبت مشکل یا خرابی جدید</span>
            </button>
          ) : isAdminOrOwner ? (
            <button
              onClick={handleOpenAddSchedule}
              className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>تعریف سرویس دوره‌ای جدید</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Tabs (Issues vs Periodic Schedules) */}
      <div className="flex items-center gap-2 border-b pb-1 text-xs font-semibold" style={{ borderColor: 'var(--hy-border)' }}>
        <button
          onClick={() => setActiveTab('issues')}
          className={`px-4 py-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'issues'
              ? 'font-bold'
              : 'border-transparent text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
          }`}
          style={
            activeTab === 'issues'
              ? { borderColor: 'var(--hy-primary)', color: 'var(--hy-primary)' }
              : undefined
          }
        >
          گزارش‌های خرابی و تعمیر ({toPersianDigits(maintenanceIssues.length)})
        </button>
        <button
          onClick={() => setActiveTab('schedules')}
          className={`px-4 py-2 border-b-2 transition-all cursor-pointer ${
            activeTab === 'schedules'
              ? 'font-bold'
              : 'border-transparent text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
          }`}
          style={
            activeTab === 'schedules'
              ? { borderColor: 'var(--hy-primary)', color: 'var(--hy-primary)' }
              : undefined
          }
        >
          سرویس‌های دوره‌ای و فصلی ({toPersianDigits(schedules.length)})
        </button>
      </div>

      {activeTab === 'issues' ? (
        <>
          {/* Search and Status Filter */}
          <div className="hy-card p-4 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-stone-400 absolute right-3 top-2.5" />
              <input
                type="text"
                placeholder="جستجوی عنوان خرابی، دستگاه یا نام سرویس‌کار..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pr-9 pl-3 py-2 text-xs border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400"
              />
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <span className="text-xs text-stone-500">وضعیت:</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-stone-200 rounded-lg bg-stone-50 text-stone-700 focus:outline-hidden"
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
              <Wrench className="w-10 h-10 text-stone-300 mx-auto" />
              <h3 className="text-sm font-bold text-[var(--hy-text)]">هیچ مورد تعمیری ثبت نشده است</h3>
              <p className="text-xs text-[var(--hy-text-muted)] max-w-sm mx-auto">
                خوشبختانه همه دستگاه‌ها در سلامت کامل هستند یا موردی با این فیلتر وجود ندارد.
              </p>
              <button
                onClick={handleOpenAddIssue}
                className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer"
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
                      ? 'ring-2 ring-[var(--hy-primary)] border-[var(--hy-primary)] bg-amber-50/30'
                      : ''
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-semibold text-amber-800">
                          {issue.assetName || 'تجهیزات عمومی'}
                        </span>
                        <h3 className="text-sm font-bold text-stone-900 leading-snug mt-0.5">
                          {issue.title}
                        </h3>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-md shrink-0 ${
                          STATUS_LABELS[issue.status]?.colorClass || 'bg-stone-100'
                        }`}
                      >
                        {STATUS_LABELS[issue.status]?.label || issue.status}
                      </span>
                    </div>

                    <p className="text-xs text-stone-600 leading-relaxed">
                      {issue.description}
                    </p>

                    {/* Metadata items */}
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-stone-500 pt-2 border-t border-stone-100">
                      <div>
                        <span className="text-stone-400">تاریخ اعلام: </span>
                        <span>{issue.reportedDate}</span>
                      </div>
                      {issue.scheduledDate && (
                        <div>
                          <span className="text-stone-400">تاریخ بازدید: </span>
                          <span>{issue.scheduledDate}</span>
                        </div>
                      )}
                      <div>
                        <span className="text-stone-400">اولویت: </span>
                        <span className={PRIORITY_LABELS[issue.priority]?.colorClass}>
                          {PRIORITY_LABELS[issue.priority]?.label}
                        </span>
                      </div>
                      {issue.warrantyMonths ? (
                        <div>
                          <span className="text-stone-400">گارانتی تعمیر: </span>
                          <span>{toPersianDigits(issue.warrantyMonths)} ماه</span>
                        </div>
                      ) : null}
                    </div>

                    {/* Technician info & cost if available */}
                    {(issue.technicianName || issue.cost) && (
                      <div className="p-2.5 rounded-lg bg-stone-50 border border-stone-100 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5 text-stone-700">
                          <User className="w-3.5 h-3.5 text-stone-400" />
                          <span>{issue.technicianName || 'تعمیرکار عمومی'}</span>
                          {issue.technicianPhone && (
                            <span className="text-stone-400 font-mono text-[11px]">
                              ({issue.technicianPhone})
                            </span>
                          )}
                        </div>
                        {issue.cost ? (
                          <span className="font-bold text-stone-900 tabular-nums">
                            {formatCurrency(issue.cost)}
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {/* Actions & Status Quick Change */}
                  <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="text-stone-400 text-[11px]">وضعیت:</span>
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
                          className="px-2 py-1 text-[11px] border border-stone-200 rounded-md bg-stone-50 text-stone-700 focus:outline-hidden cursor-pointer"
                        >
                          {Object.entries(STATUS_LABELS).map(([key, item]) => (
                            <option key={key} value={key}>
                              {item.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[11px] font-medium text-stone-700">
                          {STATUS_LABELS[issue.status]?.label || issue.status}
                        </span>
                      )}
                    </div>

                    {isAdminOrOwner && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEditIssue(issue)}
                          className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-md cursor-pointer"
                          title="ویرایش"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setIssueToDelete(issue)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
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
                    ? 'ring-2 ring-[var(--hy-primary)] border-[var(--hy-primary)] bg-amber-50/30'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-amber-800">
                      {sched.assetName}
                    </span>
                    <h3 className="text-sm font-bold text-stone-900 mt-0.5">{sched.title}</h3>
                  </div>
                  <span className="px-2 py-0.5 text-[11px] font-semibold bg-amber-50 text-amber-800 rounded-md">
                    هر {toPersianDigits(sched.frequencyMonths)} ماه
                  </span>
                </div>

                <p className="text-xs text-stone-600 leading-relaxed bg-stone-50 p-2.5 rounded-lg border border-stone-100">
                  {sched.instructions}
                </p>

                <div className="flex items-center justify-between text-xs text-stone-500 pt-2 border-t border-stone-100">
                  <div>
                    <span className="text-stone-400">آخرین اقدام: </span>
                    <span>{sched.lastDoneDate}</span>
                  </div>
                  <div>
                    <span className="text-stone-400">سررسید بعدی: </span>
                    <span className="font-semibold text-amber-900">{sched.nextDueDate}</span>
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
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                عنوان مشکل یا شرح خرابی <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                onFocus={() => setFocusedField('issueTitle')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'issueTitle' ? '' : 'مثال: افت فشار بار پکیج، لرزش لباسشویی'}
                value={formData.title || ''}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  وسیله یا دستگاه مربوطه
                </label>
                <select
                  value={formData.assetId || ''}
                  onChange={(e) => setFormData({ ...formData, assetId: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white"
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
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  اولویت اقدام
                </label>
                <select
                  value={formData.priority}
                  onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white"
                >
                  <option value="low">پایین (غیرضروری)</option>
                  <option value="medium">متوسط (عادی)</option>
                  <option value="high">بالا (مهم)</option>
                  <option value="urgent">فوری و اضطراری</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                توضیحات دقیق علامت خرابی و شواهد
              </label>
              <textarea
                rows={2}
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                onFocus={() => setFocusedField('issueDesc')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'issueDesc' ? '' : 'شرح علامت خرابی یا کد خطای دستگاه'}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  نام تکنسین یا نمایندگی
                </label>
                <input
                  type="text"
                  onFocus={() => setFocusedField('techName')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'techName' ? '' : 'مثال: مهندس احمدی'}
                  value={formData.technicianName || ''}
                  onChange={(e) => setFormData({ ...formData, technicianName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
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
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg text-left"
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
                <label className="block text-xs font-semibold text-stone-700 mb-1">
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
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
              <button
                type="button"
                onClick={() => {
                  setIsAddIssueModalOpen(false);
                  setEditingIssue(null);
                }}
                className="px-4 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 bg-stone-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-lg cursor-pointer"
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
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                عنوان سرویس دوره‌ای <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                onFocus={() => setFocusedField('schedTitle')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'schedTitle' ? '' : 'مثال: شستشوی فیلتر کولر گازی'}
                value={scheduleData.title || ''}
                onChange={(e) => setScheduleData({ ...scheduleData, title: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  دستگاه مرتبط
                </label>
                <select
                  value={scheduleData.assetId || ''}
                  onChange={(e) => setScheduleData({ ...scheduleData, assetId: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white"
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
                <label className="block text-xs font-semibold text-stone-700 mb-1">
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
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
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
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                دستورالعمل و نکات انجام سرویس
              </label>
              <textarea
                rows={2}
                value={scheduleData.instructions || ''}
                onChange={(e) => setScheduleData({ ...scheduleData, instructions: e.target.value })}
                onFocus={() => setFocusedField('schedInstr')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'schedInstr' ? '' : 'شرح مراحل کار و نکات ایمنی'}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setIsAddScheduleModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-lg cursor-pointer"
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
