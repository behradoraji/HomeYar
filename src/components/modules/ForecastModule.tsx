import React, { useMemo, useState } from 'react';
import {
  AppLanguage,
  FinancialTransaction,
  InstallmentPlan,
  MaintenanceIssue,
  MonthlyBudget,
  NavigationModule,
  RecurringTemplate,
  UserRole,
  UtilityService,
  VehicleServiceLog,
} from '../../types';
import { buildComprehensiveNextMonthForecast } from '../../utils/expenseForecast';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import { CurrencyInput } from '../common/CurrencyInput';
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
  TrendingUp,
  BarChart3,
  Wallet,
  CreditCard,
  Zap,
  Car,
  Wrench,
  ShoppingCart,
  ArrowLeft,
  SlidersHorizontal,
  CheckCircle2,
} from 'lucide-react';

interface ForecastModuleProps {
  transactions: FinancialTransaction[];
  budget?: MonthlyBudget;
  installments: InstallmentPlan[];
  utilities: UtilityService[];
  recurringTemplates?: RecurringTemplate[];
  vehicleLogs: VehicleServiceLog[];
  maintenanceIssues: MaintenanceIssue[];
  currentUserRole?: UserRole;
  language?: AppLanguage;
  onApplyBudget: (suggestedAmount: number, nextMonthLabel: string) => void;
  onNavigate: (module: NavigationModule) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  utilities: 'قبوض و انشعابات',
  building_charge: 'شارژ ساختمان',
  maintenance: 'تعمیرات و نگهداری',
  groceries: 'مواد غذایی و خواربار',
  household_goods: 'وسایل و ابزار خانه',
  internet_comms: 'اینترنت و ارتباطات',
  taxes_insurance: 'بیمه و عوارض',
  other: 'سایر مخارج',
};

export const ForecastModule: React.FC<ForecastModuleProps> = ({
  transactions,
  budget,
  installments,
  utilities,
  recurringTemplates = [],
  vehicleLogs,
  maintenanceIssues,
  currentUserRole = 'owner',
  language = 'fa',
  onApplyBudget,
  onNavigate,
}) => {
  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';
  const isEn = language === 'en';

  const [smaWindow, setSmaWindow] = useState<number>(3);

  const activeInstallmentAmounts = useMemo(
    () =>
      installments
        .filter((i) => i.status !== 'completed' && i.paidInstallments < i.totalInstallments)
        .map((i) => i.installmentAmount || 0),
    [installments]
  );

  const unpaidBills = useMemo(
    () => utilities.filter((u) => u.paymentStatus !== 'paid'),
    [utilities]
  );

  const unpaidBillAmounts = useMemo(
    () => unpaidBills.map((u) => u.billAmount || 0),
    [unpaidBills]
  );

  const unpaidBillTitles = useMemo(
    () => unpaidBills.map((u) => u.title),
    [unpaidBills]
  );

  const vehicleLogCosts = useMemo(
    () => vehicleLogs.map((l) => l.cost || 0),
    [vehicleLogs]
  );

  const pendingMaintenanceEstimate = useMemo(
    () =>
      maintenanceIssues
        .filter((m) => m.status !== 'completed' && m.status !== 'cancelled')
        .reduce((s, m) => s + (m.cost || 0), 0),
    [maintenanceIssues]
  );

  const forecast = useMemo(
    () =>
      buildComprehensiveNextMonthForecast({
        transactions,
        installmentAmounts: activeInstallmentAmounts,
        unpaidBillAmounts,
        unpaidBillTitles,
        recurringTemplates,
        vehicleLogCosts,
        windowSize: smaWindow,
        language,
      }),
    [
      transactions,
      activeInstallmentAmounts,
      unpaidBillAmounts,
      unpaidBillTitles,
      recurringTemplates,
      vehicleLogCosts,
      smaWindow,
      language,
    ]
  );

  // Interactive custom adjustments ("What-If" next-month planner)
  const [customGroceries, setCustomGroceries] = useState<number>(0);
  const [customTransportVehicle, setCustomTransportVehicle] = useState<number>(0);
  const [customOtherReserve, setCustomOtherReserve] = useState<number>(0);

  const plannedAddonsTotal = customGroceries + customTransportVehicle + customOtherReserve;
  const totalSimulatedForecast =
    forecast.combinedProjectedTotal + pendingMaintenanceEstimate + plannedAddonsTotal;
  const simulatedBudgetTarget =
    totalSimulatedForecast > 0
      ? Math.ceil(totalSimulatedForecast / 100000) * 100000
      : 0;

  const budgetLimit = budget?.totalAllocated || 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="hy-card p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span>برنامه‌ریزی و برآورد هوشمند بودجه</span>
            <span aria-hidden="true">·</span>
            <span>{forecast.sma.nextMonthLabel}</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            پیش‌بینی هزینه‌های ماه آینده
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            ترکیب میانگین متحرک ساده (SMA) سوابق مالی با اقساط فعال، قبوض پرداخت‌نشده، خودرو و برآورد تعمیرات پیش‌رو
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-[var(--hy-surface-muted)] p-1 rounded-xl border border-[var(--hy-border)] text-xs font-semibold">
            {[2, 3, 6].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setSmaWindow(w)}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors tabular-nums ${
                  smaWindow === w
                    ? 'hy-btn-primary'
                    : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                }`}
              >
                بازه {toPersianDigits(w)} ماهه
              </button>
            ))}
          </div>

          {isAdminOrOwner && simulatedBudgetTarget > 0 && (
            <button
              type="button"
              onClick={() => onApplyBudget(simulatedBudgetTarget, forecast.sma.nextMonthLabel)}
              className="hy-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer shadow-xs"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>اعمال به عنوان بودجه ماه آینده</span>
            </button>
          )}
        </div>
      </div>

      {/* Breakdown KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="hy-card p-4 rounded-2xl space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>جمع کل پیش‌بینی ماه آینده</span>
            <TrendingUp className="w-4 h-4 text-[var(--hy-primary)]" />
          </div>
          <div className="text-xl font-black text-[var(--hy-primary)] tabular-nums">
            {formatCurrency(totalSimulatedForecast)}
          </div>
          <div className="text-[11px] text-[var(--hy-text-subtle)] tabular-nums">
            پیشنهاد بودجه رند: {formatCurrency(simulatedBudgetTarget)}
          </div>
        </div>

        <div className="hy-card p-4 rounded-2xl space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>مخارج جاری (میانگین SMA)</span>
            <BarChart3 className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {formatCurrency(forecast.sma.nextMonthForecast)}
          </div>
          <div className="text-[11px] text-[var(--hy-text-subtle)] tabular-nums">
            بر اساس {toPersianDigits(forecast.sma.monthsWithData)} ماه سابقه هزینه
          </div>
        </div>

        <div className="hy-card p-4 rounded-2xl space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>تعهد اقساط ماه آینده</span>
            <CreditCard className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {formatCurrency(forecast.activeInstallmentsMonthly)}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('installments')}
            className="text-[11px] text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
          >
            <span>مدیریت اقساط</span>
            <ArrowLeft className="w-3 h-3" />
          </button>
        </div>

        <div className="hy-card p-4 rounded-2xl space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>قبوض، تکرارشونده و تعمیرات</span>
            <Zap className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
            {formatCurrency(
              forecast.unpaidBillsTotal + forecast.recurringMonthlyTotal + pendingMaintenanceEstimate
            )}
          </div>
          <div className="text-[11px] text-[var(--hy-text-subtle)] tabular-nums">
            تکرارشونده: {formatCurrency(forecast.recurringMonthlyTotal)} · قبوض:{' '}
            {formatCurrency(forecast.unpaidBillsTotal)}
          </div>
        </div>
      </div>

      {/* Main Chart + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="hy-card lg:col-span-7 p-5 rounded-2xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--hy-border)]">
            <div>
              <h3 className="text-sm font-bold text-[var(--hy-text)]">
                روند هزینه‌های ماهانه و خط میانگین متحرک
              </h3>
              <p className="text-xs text-[var(--hy-text-muted)]">
                مقایسه هزینه واقعی ماه‌های اخیر با برآورد {forecast.sma.nextMonthLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="text-xs text-[var(--hy-primary)] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>دفتر امور مالی</span>
              <ArrowLeft className="w-3 h-3" />
            </button>
          </div>

          {forecast.sma.series.length === 0 ? (
            <div className="py-12 px-4 text-center rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2.5">
              <BarChart3 className="w-8 h-8 text-[var(--hy-primary)] mx-auto" />
              <div className="text-xs font-bold text-[var(--hy-text)]">
                هنوز سابقه هزینه‌ای برای رسم نمودار تاریخی ثبت نشده است
              </div>
              <p className="text-[11px] text-[var(--hy-text-muted)] max-w-md mx-auto leading-relaxed">
                از بخش «شبیه‌ساز برنامه‌ریزی دستی» در کنار این کارت استفاده کنید یا اولین هزینه‌ها را در امور مالی ثبت نمایید تا نمودار خودکار ترسیم شود.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={forecast.sma.series}
                  barSize={20}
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
                  <Legend wrapperStyle={{ fontSize: '10px', fontFamily: 'Vazirmatn, sans-serif' }} />
                  {budgetLimit > 0 && (
                    <ReferenceLine
                      y={budgetLimit}
                      stroke="#dc2626"
                      strokeDasharray="4 4"
                      label={{
                        value: 'بودجه فعلی',
                        position: 'insideTopRight',
                        fill: '#dc2626',
                        fontSize: 10,
                      }}
                    />
                  )}
                  <Bar
                    dataKey="actualExpense"
                    name="هزینه واقعی ماه"
                    fill="var(--hy-primary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="forecastExpense"
                    name="پیش‌بینی ماه آینده (SMA)"
                    fill="var(--hy-secondary)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="movingAverage"
                    name={`میانگین متحرک (${toPersianDigits(forecast.sma.smaWindow)} ماهه)`}
                    stroke="#D4821C"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#D4821C', strokeWidth: 0 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Top SMA Category Shares */}
          {forecast.sma.categoryBreakdown.length > 0 && (
            <div className="pt-3 border-t border-[var(--hy-border)] space-y-2">
              <div className="text-xs font-bold text-[var(--hy-text)]">
                میانگین هزینه‌های ماهانه به تفکیک سرفصل
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {forecast.sma.categoryBreakdown.map((item) => (
                  <div
                    key={item.category}
                    className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-between text-xs tabular-nums"
                  >
                    <span className="text-[var(--hy-text)] truncate">
                      {CATEGORY_LABELS[item.category] || item.category} (
                      {toPersianDigits(item.sharePercent)}٪)
                    </span>
                    <strong className="text-[var(--hy-text)] shrink-0">
                      {formatCurrency(item.averageAmount)}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Interactive Next-Month What-If Budget Simulator */}
        <div className="hy-card lg:col-span-5 p-5 rounded-2xl space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[var(--hy-border)]">
              <div className="w-9 h-9 rounded-xl hy-btn-soft border border-[var(--hy-primary-soft-border)] flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--hy-text)]">
                  شبیه‌ساز و برآورد دستی ماه آینده
                </h3>
                <p className="text-[11px] text-[var(--hy-text-muted)]">
                  هزینه‌های پیش‌بینی‌شده خاص ماه آینده را اضافه کنید تا سقف بودجه دقیق محاسبه شود
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--hy-text)] mb-1">
                  <ShoppingCart className="w-3.5 h-3.5 text-emerald-600" />
                  <span>برآورد خرید و خواربار اضافی ماه آینده (تومان)</span>
                </label>
                <CurrencyInput
                  value={customGroceries}
                  onChange={setCustomGroceries}
                  placeholder="مثلاً خرید عمده یا مهمانی"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--hy-text)] mb-1">
                  <Car className="w-3.5 h-3.5 text-sky-600" />
                  <span>سرویس یا بیمه خودرو پیش‌رو (تومان)</span>
                </label>
                <CurrencyInput
                  value={customTransportVehicle}
                  onChange={setCustomTransportVehicle}
                  placeholder="مثلاً تمدید بیمه یا تعویض لاستیک"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--hy-text)] mb-1">
                  <Wrench className="w-3.5 h-3.5 text-amber-600" />
                  <span>ذخیره اضطراری و سایر مخارج پیش‌بینی‌شده (تومان)</span>
                </label>
                <CurrencyInput
                  value={customOtherReserve}
                  onChange={setCustomOtherReserve}
                  placeholder="مبلغ ذخیره یا خرید ضروری"
                />
              </div>
            </div>

            {/* Summary Calculation Sheet */}
            <div className="p-4 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--hy-text-muted)]">میانگین مخارج گذشته (SMA)</span>
                <span className="font-semibold text-[var(--hy-text)] tabular-nums">
                  {formatCurrency(forecast.sma.nextMonthForecast)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--hy-text-muted)]">اقساط ماهانه فعال</span>
                <span className="font-semibold text-[var(--hy-text)] tabular-nums">
                  {formatCurrency(forecast.activeInstallmentsMonthly)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--hy-text-muted)]">قبوض و تعمیرات جاری</span>
                <span className="font-semibold text-[var(--hy-text)] tabular-nums">
                  {formatCurrency(forecast.unpaidBillsTotal + pendingMaintenanceEstimate)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--hy-text-muted)]">الگوهای تکرارشونده ماهانه</span>
                <span className="font-semibold text-[var(--hy-text)] tabular-nums">
                  {formatCurrency(forecast.recurringMonthlyTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--hy-text-muted)]">برآورد دستی اضافی</span>
                <span className="font-semibold text-[var(--hy-text)] tabular-nums">
                  {formatCurrency(plannedAddonsTotal)}
                </span>
              </div>
              <div className="pt-2 border-t border-[var(--hy-border)] flex items-center justify-between">
                <span className="font-bold text-[var(--hy-text)]">جمع کل برآورد ماه آینده</span>
                <span className="text-sm font-black text-[var(--hy-primary)] tabular-nums">
                  {formatCurrency(totalSimulatedForecast)}
                </span>
              </div>
            </div>
          </div>

          {isAdminOrOwner && simulatedBudgetTarget > 0 && (
            <button
              type="button"
              onClick={() => onApplyBudget(simulatedBudgetTarget, forecast.sma.nextMonthLabel)}
              className="hy-btn-primary w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold cursor-pointer mt-2"
            >
              <Wallet className="w-4 h-4" />
              <span>
                اعمال بودجه {formatCurrency(simulatedBudgetTarget)} برای {forecast.sma.nextMonthLabel}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
