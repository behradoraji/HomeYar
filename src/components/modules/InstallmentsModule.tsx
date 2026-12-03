import React, { useEffect, useMemo, useState } from 'react';
import {
  InstallmentCategory,
  InstallmentPlan,
  UserRole,
  NavigationDeepLink,
} from '../../types';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import {
  addPersianMonths,
  getDaysUntilPersianDate,
  getTodayPersian,
} from '../../utils/persianDate';
import {
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Edit2,
  Landmark,
  Layers,
  Plus,
  Trash2,
  Wallet,
  AlertTriangle,
  ShoppingBag,
  Building2,
  Car,
  Users,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { CurrencyInput } from '../common/CurrencyInput';
import { ConfirmDialog } from '../common/ConfirmDialog';

interface InstallmentsModuleProps {
  homeId: string;
  installments: InstallmentPlan[];
  currentUserRole?: UserRole;
  currentUserName?: string;
  focusTarget?: NavigationDeepLink | null;
  onAddInstallment: (plan: Omit<InstallmentPlan, 'id'>) => void;
  onUpdateInstallment: (plan: InstallmentPlan) => void;
  onDeleteInstallment: (id: string) => void;
  onRecordPayment: (id: string) => void;
}

const INSTALLMENT_CATEGORY_META: Record<
  InstallmentCategory,
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  bank_loan: { label: 'وام بانکی', icon: Landmark, tone: 'text-sky-700 bg-sky-50 border-sky-200' },
  credit_purchase: { label: 'خرید قسطی کالا', icon: ShoppingBag, tone: 'text-amber-700 bg-amber-50 border-amber-200' },
  housing_rent: { label: 'قسط مسکن / اجاره', icon: Building2, tone: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
  vehicle_loan: { label: 'اقساط خودرو', icon: Car, tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  family_debt: { label: 'قرض‌الحسنه / خانگی', icon: Users, tone: 'text-purple-700 bg-purple-50 border-purple-200' },
  other: { label: 'سایر اقساط', icon: Layers, tone: 'text-stone-700 bg-stone-100 border-stone-200' },
};

export const InstallmentsModule: React.FC<InstallmentsModuleProps> = ({
  homeId,
  installments,
  currentUserRole = 'owner',
  focusTarget,
  onAddInstallment,
  onUpdateInstallment,
  onDeleteInstallment,
  onRecordPayment,
}) => {
  const today = useMemo(() => getTodayPersian().str, []);
  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';

  const [filterTab, setFilterTab] = useState<'active' | 'due_soon' | 'completed' | 'all'>('active');
  const [categoryFilter, setCategoryFilter] = useState<'all' | InstallmentCategory>('all');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<InstallmentPlan | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!focusTarget || focusTarget.module !== 'installments') return;
    const rawId = focusTarget.itemId?.trim();
    const rawTitle = focusTarget.itemTitle
      ?.replace(/^قسط\s+[۰-۹0-9]+\s+از\s+[۰-۹0-9]+:\s*/i, '')
      .trim()
      .toLowerCase();

    const matched =
      (rawId && installments.find((i) => i.id === rawId)) ||
      (rawTitle &&
        installments.find((i) => {
          const t = i.title.trim().toLowerCase();
          return t === rawTitle || t.includes(rawTitle) || rawTitle.includes(t);
        })) ||
      null;

    if (!matched) return;
    setFilterTab('all');
    setCategoryFilter('all');
    setHighlightedId(matched.id);

    const t1 = window.setTimeout(() => {
      document.getElementById(`hy-inst-${matched.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 120);
    const t2 = window.setTimeout(() => setHighlightedId(null), 3600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusTarget, installments]);

  const [formData, setFormData] = useState<{
    title: string;
    category: InstallmentCategory;
    lenderName: string;
    installmentAmount: number;
    totalInstallments: number;
    paidInstallments: number;
    startDate: string;
    autoRecordExpense: boolean;
    notes: string;
  }>({
    title: '',
    category: 'bank_loan',
    lenderName: '',
    installmentAmount: 0,
    totalInstallments: 12,
    paidInstallments: 0,
    startDate: today,
    autoRecordExpense: true,
    notes: '',
  });

  const computedPreview = useMemo(() => {
    const start = formData.startDate || today;
    const total = Math.max(1, Math.round(formData.totalInstallments) || 1);
    const paid = Math.min(total, Math.max(0, Math.round(formData.paidInstallments) || 0));
    const offset = paid >= total ? Math.max(0, total - 1) : paid;
    const nextDue = addPersianMonths(start, offset);
    const finalDue = addPersianMonths(start, Math.max(0, total - 1));
    return { nextDue, finalDue, isDone: paid >= total };
  }, [formData.startDate, formData.totalInstallments, formData.paidInstallments, today]);

  const activePlans = useMemo(
    () => installments.filter((i) => i.status !== 'completed' && i.paidInstallments < i.totalInstallments),
    [installments]
  );
  const completedPlans = useMemo(
    () => installments.filter((i) => i.status === 'completed' || i.paidInstallments >= i.totalInstallments),
    [installments]
  );

  const monthlyCommitmentTotal = useMemo(
    () => activePlans.reduce((sum, i) => sum + (i.installmentAmount || 0), 0),
    [activePlans]
  );

  const remainingDebtTotal = useMemo(
    () =>
      activePlans.reduce((sum, i) => {
        const remCount = Math.max(0, i.totalInstallments - i.paidInstallments);
        return sum + remCount * (i.installmentAmount || 0);
      }, 0),
    [activePlans]
  );

  const dueSoonPlans = useMemo(
    () =>
      activePlans.filter((i) => {
        const days = getDaysUntilPersianDate(i.nextDueDate);
        return days <= 7;
      }),
    [activePlans]
  );

  const filteredPlans = useMemo(() => {
    return installments
      .filter((plan) => {
        const isDone = plan.status === 'completed' || plan.paidInstallments >= plan.totalInstallments;
        if (filterTab === 'active' && isDone) return false;
        if (filterTab === 'completed' && !isDone) return false;
        if (filterTab === 'due_soon') {
          if (isDone) return false;
          if (getDaysUntilPersianDate(plan.nextDueDate) > 7) return false;
        }
        if (categoryFilter !== 'all' && plan.category !== categoryFilter) return false;
        return true;
      })
      .sort((a, b) => getDaysUntilPersianDate(a.nextDueDate) - getDaysUntilPersianDate(b.nextDueDate));
  }, [installments, filterTab, categoryFilter]);

  const openAddModal = () => {
    setEditingPlan(null);
    setFormData({
      title: '',
      category: 'bank_loan',
      lenderName: '',
      installmentAmount: 0,
      totalInstallments: 12,
      paidInstallments: 0,
      startDate: today,
      autoRecordExpense: true,
      notes: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (plan: InstallmentPlan) => {
    setEditingPlan(plan);
    setFormData({
      title: plan.title,
      category: plan.category,
      lenderName: plan.lenderName || '',
      installmentAmount: plan.installmentAmount,
      totalInstallments: plan.totalInstallments,
      paidInstallments: plan.paidInstallments,
      startDate: plan.startDate,
      autoRecordExpense: plan.autoRecordExpense,
      notes: plan.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim() || formData.installmentAmount <= 0) return;

    const totalInst = Math.max(1, Math.round(formData.totalInstallments) || 1);
    const paidInst = Math.min(totalInst, Math.max(0, Math.round(formData.paidInstallments) || 0));
    const computedTotalAmount = totalInst * Math.max(0, Math.round(formData.installmentAmount));
    const status = paidInst >= totalInst ? 'completed' : 'active';
    const effectiveStartDate = formData.startDate || today;
    const nextMonthOffset = paidInst >= totalInst ? Math.max(0, totalInst - 1) : paidInst;
    const computedNextDueDate = addPersianMonths(effectiveStartDate, nextMonthOffset);

    if (editingPlan) {
      onUpdateInstallment({
        ...editingPlan,
        title: formData.title.trim(),
        category: formData.category,
        lenderName: formData.lenderName.trim() || undefined,
        totalAmount: computedTotalAmount,
        installmentAmount: Math.round(formData.installmentAmount),
        totalInstallments: totalInst,
        paidInstallments: paidInst,
        startDate: effectiveStartDate,
        nextDueDate: computedNextDueDate,
        autoRecordExpense: formData.autoRecordExpense,
        status,
        notes: formData.notes.trim() || undefined,
      });
    } else {
      onAddInstallment({
        homeId,
        title: formData.title.trim(),
        category: formData.category,
        lenderName: formData.lenderName.trim() || undefined,
        totalAmount: computedTotalAmount,
        installmentAmount: Math.round(formData.installmentAmount),
        totalInstallments: totalInst,
        paidInstallments: paidInst,
        startDate: effectiveStartDate,
        nextDueDate: computedNextDueDate,
        autoRecordExpense: formData.autoRecordExpense,
        status,
        notes: formData.notes.trim() || undefined,
      });
    }

    setIsModalOpen(false);
    setEditingPlan(null);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="hy-card p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span>مدیریت وام‌ها و تعهدات ماهانه</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{toPersianDigits(activePlans.length)} پرونده فعال</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">اقساط و بازپرداخت‌های خانه</h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            پیگیری سررسید قسط بعدی، تعداد اقساط باقی‌مانده و ثبت خودکار پرداخت‌ها در امور مالی و پیش‌بینی ماه آینده
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="hy-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer shadow-xs shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>ثبت قسط یا وام جدید</span>
        </button>
      </div>

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="hy-card p-4 rounded-2xl space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>تعهد قسط ماهانه فعلی</span>
            <Wallet className="w-4 h-4 text-[var(--hy-primary)]" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {formatCurrency(monthlyCommitmentTotal)}
          </div>
          <div className="text-[11px] text-[var(--hy-text-subtle)]">
            در هزینه ماهانه و پیش‌بینی ماه آینده لحاظ می‌شود
          </div>
        </div>

        <div className="hy-card p-4 rounded-2xl space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>مجموع بدهی باقی‌مانده</span>
            <CreditCard className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {formatCurrency(remainingDebtTotal)}
          </div>
          <div className="text-[11px] text-[var(--hy-text-subtle)]">
            جمع کل اقساط پرداخت‌نشده
          </div>
        </div>

        <div className="hy-card p-4 rounded-2xl space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>سررسید نزدیک (۷ روز آینده)</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {toPersianDigits(dueSoonPlans.length)} مورد
          </div>
          <div className="text-[11px] text-[var(--hy-text-subtle)]">
            نیازمند پیگیری و پرداخت
          </div>
        </div>

        <div className="hy-card p-4 rounded-2xl space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>پرونده‌های تسویه‌شده</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {toPersianDigits(completedPlans.length)} پرونده
          </div>
          <div className="text-[11px] text-[var(--hy-text-subtle)]">
            اقساط به پایان رسیده
          </div>
        </div>
      </div>

      {/* Filters Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-[var(--hy-surface)] p-1 rounded-xl border border-[var(--hy-border)] text-xs font-semibold">
          {(
            [
              { id: 'active', label: `اقساط فعال (${toPersianDigits(activePlans.length)})` },
              { id: 'due_soon', label: `سررسید نزدیک (${toPersianDigits(dueSoonPlans.length)})` },
              { id: 'completed', label: `تسویه‌شده (${toPersianDigits(completedPlans.length)})` },
              { id: 'all', label: `همه (${toPersianDigits(installments.length)})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterTab(t.id)}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                filterTab === t.id
                  ? 'hy-btn-primary'
                  : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | InstallmentCategory)}
          className="px-3 py-2 text-xs font-semibold rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface)] text-[var(--hy-text)] cursor-pointer"
        >
          <option value="all">همه دسته‌بندی‌های اقساط</option>
          {(Object.keys(INSTALLMENT_CATEGORY_META) as InstallmentCategory[]).map((cat) => (
            <option key={cat} value={cat}>
              {INSTALLMENT_CATEGORY_META[cat].label}
            </option>
          ))}
        </select>
      </div>

      {/* Installments Cards Grid */}
      {filteredPlans.length === 0 ? (
        <div className="hy-card p-12 rounded-2xl text-center space-y-3">
          <CalendarClock className="w-10 h-10 text-[var(--hy-text-subtle)] mx-auto" />
          <h3 className="text-sm font-bold text-[var(--hy-text)]">
            هنوز قسط یا تعهدی در این بخش ثبت نشده است
          </h3>
          <p className="text-xs text-[var(--hy-text-muted)] max-w-md mx-auto">
            وام بانکی، خرید اقساطی، قسط مسکن یا خودرو را ثبت کنید تا زمان سررسید و مبلغ تعهد ماهانه در داشبورد، تقویم و پیش‌بینی مخارج لحاظ شود.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="hy-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ثبت اولین قسط</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPlans.map((plan) => {
            const catMeta = INSTALLMENT_CATEGORY_META[plan.category] || INSTALLMENT_CATEGORY_META.other;
            const CatIcon = catMeta.icon;
            const isCompleted =
              plan.status === 'completed' || plan.paidInstallments >= plan.totalInstallments;
            const remainingCount = Math.max(0, plan.totalInstallments - plan.paidInstallments);
            const remainingAmount = remainingCount * plan.installmentAmount;
            const progressPercent = Math.min(
              100,
              Math.round((plan.paidInstallments / Math.max(1, plan.totalInstallments)) * 100)
            );
            const daysLeft = getDaysUntilPersianDate(plan.nextDueDate);

            return (
              <div
                key={plan.id}
                id={`hy-inst-${plan.id}`}
                className={`hy-card p-5 rounded-2xl flex flex-col justify-between gap-4 transition-all ${
                  highlightedId === plan.id
                    ? 'ring-2 ring-[var(--hy-primary)] border-[var(--hy-primary)] bg-amber-50/30'
                    : ''
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`p-2.5 rounded-xl border shrink-0 ${catMeta.tone}`}>
                        <CatIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-[var(--hy-text-muted)]">
                          {catMeta.label}
                          {plan.lenderName ? ` · ${plan.lenderName}` : ''}
                        </div>
                        <h3 className="text-sm font-bold text-[var(--hy-text)] truncate">
                          {plan.title}
                        </h3>
                      </div>
                    </div>

                    {isCompleted ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 shrink-0">
                        تسویه‌شده
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 tabular-nums ${
                          daysLeft < 0
                            ? 'bg-rose-100 text-rose-800'
                            : daysLeft <= 5
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)]'
                        }`}
                      >
                        {daysLeft < 0
                          ? `عقب‌افتاده (${toPersianDigits(Math.abs(daysLeft))} روز)`
                          : daysLeft === 0
                            ? 'سررسید امروز'
                            : `${toPersianDigits(daysLeft)} روز تا قسط`}
                      </span>
                    )}
                  </div>

                  {/* Amounts Strip */}
                  <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-xs">
                    <div>
                      <div className="text-[10px] text-[var(--hy-text-muted)]">مبلغ هر قسط</div>
                      <div className="font-extrabold text-[var(--hy-text)] tabular-nums mt-0.5">
                        {formatCurrency(plan.installmentAmount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--hy-text-muted)]">مانده کل اقساط</div>
                      <div className="font-bold text-[var(--hy-text)] tabular-nums mt-0.5">
                        {formatCurrency(remainingAmount)}
                      </div>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-[var(--hy-text-muted)]">
                        پیشرفت پرداخت: {toPersianDigits(plan.paidInstallments)} از{' '}
                        {toPersianDigits(plan.totalInstallments)} قسط
                      </span>
                      <span className="font-bold text-[var(--hy-primary)]">
                        {toPersianDigits(progressPercent)}٪
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--hy-surface-muted)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${progressPercent}%`,
                          backgroundColor: isCompleted ? '#16a34a' : 'var(--hy-primary)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--hy-text-muted)]">
                    <span className="tabular-nums">
                      {isCompleted
                        ? `تاریخ آخرین پرداخت: ${toPersianDigits(plan.lastPaidDate || plan.nextDueDate)}`
                        : `سررسید قسط بعدی: ${toPersianDigits(plan.nextDueDate)}`}
                    </span>
                    <span className="tabular-nums">
                      باقی‌مانده: {toPersianDigits(remainingCount)} قسط
                    </span>
                  </div>

                  {plan.notes && (
                    <p className="text-[11px] text-[var(--hy-text-subtle)] line-clamp-2">
                      {plan.notes}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="pt-3 border-t border-[var(--hy-border)] flex items-center justify-between gap-2">
                  {!isCompleted ? (
                    <button
                      type="button"
                      onClick={() => onRecordPayment(plan.id)}
                      className="hy-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>ثبت پرداخت این قسط</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>تمامی اقساط تسویه شد</span>
                    </span>
                  )}

                  {isAdminOrOwner && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(plan)}
                        className="p-2 rounded-lg text-[var(--hy-text-muted)] hover:bg-[var(--hy-surface-muted)] hover:text-[var(--hy-text)] cursor-pointer"
                        title="ویرایش قسط"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingId(plan.id)}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="حذف قسط"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Installment Modal */}
      {isModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsModalOpen(false);
            setEditingPlan(null);
          }}
          title={editingPlan ? 'ویرایش پرونده قسط' : 'ثبت قسط یا وام جدید'}
          description="مشخصات قسط را وارد کنید تا سررسید آن در تقویم یادآورها و پیش‌بینی هزینه ماه آینده محاسبه شود."
          maxWidth="md"
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                عنوان قسط یا وام <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="مثال: وام مسکن، قسط خودرو، خرید قسطی یخچال..."
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  دسته‌بندی قسط
                </label>
                <select
                  value={formData.category}
                  onChange={(e) =>
                    setFormData({ ...formData, category: e.target.value as InstallmentCategory })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white"
                >
                  {(Object.keys(INSTALLMENT_CATEGORY_META) as InstallmentCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {INSTALLMENT_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  بانک / فروشگاه / دریافت‌کننده
                </label>
                <input
                  type="text"
                  placeholder="مثال: بانک مسکن، دیجی‌پی..."
                  value={formData.lenderName}
                  onChange={(e) => setFormData({ ...formData, lenderName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                مبلغ هر قسط (تومان) <span className="text-rose-500">*</span>
              </label>
              <CurrencyInput
                value={formData.installmentAmount}
                onChange={(val) => setFormData({ ...formData, installmentAmount: val })}
                placeholder="مبلغ ماهانه قسط"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  تعداد کل اقساط
                </label>
                <input
                  type="number"
                  min={1}
                  max={360}
                  required
                  value={formData.totalInstallments}
                  onChange={(e) =>
                    setFormData({ ...formData, totalInstallments: Number(e.target.value) || 1 })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  تعداد پرداخت‌شده تاکنون
                </label>
                <input
                  type="number"
                  min={0}
                  max={formData.totalInstallments}
                  value={formData.paidInstallments}
                  onChange={(e) =>
                    setFormData({ ...formData, paidInstallments: Number(e.target.value) || 0 })
                  }
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <PersianDatePicker
                label="تاریخ شروع اولین قسط (مبنای ثبت ماهانه در تقویم)"
                value={formData.startDate}
                onChange={(val) => setFormData({ ...formData, startDate: val })}
              />
              <div className="p-3 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="text-[var(--hy-text-muted)]">
                  <span>{computedPreview.isDone ? 'تاریخ آخرین قسط:' : 'سررسید قسط بعدی (محاسبه خودکار):'} </span>
                  <strong className="text-[var(--hy-primary)] tabular-nums">
                    {toPersianDigits(computedPreview.nextDue)}
                  </strong>
                </div>
                <div className="text-[var(--hy-text-muted)]">
                  <span>پایان کل اقساط: </span>
                  <strong className="text-[var(--hy-text)] tabular-nums">
                    {toPersianDigits(computedPreview.finalDue)}
                  </strong>
                </div>
              </div>
              <p className="text-[11px] text-[var(--hy-text-subtle)]">
                تمامی روزهای پرداخت اقساط از تاریخ شروع تا پایان دوره، به‌صورت خودکار ماه‌به‌ماه در تقویم داشبورد و تقویم یادآورها ثبت می‌شوند.
              </p>
            </div>

            <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer select-none bg-stone-50 p-3 rounded-xl border border-stone-200">
              <input
                type="checkbox"
                checked={formData.autoRecordExpense}
                onChange={(e) =>
                  setFormData({ ...formData, autoRecordExpense: e.target.checked })
                }
                className="rounded border-stone-300"
              />
              <span>هنگام زدن «ثبت پرداخت قسط»، هزینه آن به‌صورت خودکار در امور مالی ثبت شود</span>
            </label>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                توضیحات یا شماره حساب / قرارداد
              </label>
              <textarea
                rows={2}
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
                placeholder="یادداشت دلخواه..."
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingPlan(null);
                }}
                className="px-4 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-lg cursor-pointer"
              >
                {editingPlan ? 'ذخیره تغییرات' : 'ثبت قسط'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deletingId && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setDeletingId(null)}
          onConfirm={() => {
            onDeleteInstallment(deletingId);
            setDeletingId(null);
          }}
          title="حذف پرونده قسط"
          message="آیا از حذف این قسط مطمئن هستید؟ تراکنش‌های مالی ثبت‌شده قبلی دست‌نخورده باقی می‌مانند."
          confirmLabel="بله، حذف شود"
          danger={true}
        />
      )}
    </div>
  );
};
