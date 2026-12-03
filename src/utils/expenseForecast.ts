import { FinancialTransaction, AppLanguage, InstallmentPlan, RecurringTemplate } from '../types';
import { getTodayPersian, parsePersianDate, PERSIAN_MONTHS } from './persianDate';
import { toPersianDigits } from './formatters';

export interface MonthlyInstallmentSummary {
  activeCount: number;
  totalMonthlyCommitment: number;
  alreadyRecordedThisMonth: number;
  pendingMonthlyCommitment: number;
}

export const computeMonthlyInstallmentSummary = (
  installments: InstallmentPlan[] = []
): MonthlyInstallmentSummary => {
  const today = getTodayPersian();
  const activePlans = installments.filter(
    (inst) =>
      inst.status === 'active' &&
      inst.paidInstallments < inst.totalInstallments &&
      (inst.installmentAmount || 0) > 0
  );

  let totalMonthlyCommitment = 0;
  let alreadyRecordedThisMonth = 0;

  activePlans.forEach((inst) => {
    const amount = Math.max(0, Math.round(inst.installmentAmount || 0));
    totalMonthlyCommitment += amount;

    if (inst.autoRecordExpense && inst.lastPaidDate) {
      const paidParsed = parsePersianDate(inst.lastPaidDate);
      if (paidParsed.year === today.year && paidParsed.month === today.month) {
        alreadyRecordedThisMonth += amount;
      }
    }
  });

  return {
    activeCount: activePlans.length,
    totalMonthlyCommitment,
    alreadyRecordedThisMonth,
    pendingMonthlyCommitment: Math.max(0, totalMonthlyCommitment - alreadyRecordedThisMonth),
  };
};

export interface MonthlyExpensePoint {
  monthCode: number;
  label: string;
  shortLabel: string;
  actualExpense: number | null;
  movingAverage: number | null;
  forecastExpense: number | null;
  isForecast: boolean;
  transactionCount: number;
}

export interface CategorySmaBreakdown {
  category: string;
  averageAmount: number;
  sharePercent: number;
}

export interface ExpenseForecastResult {
  series: MonthlyExpensePoint[];
  monthsWithData: number;
  smaWindow: number;
  nextMonthLabel: string;
  nextMonthForecast: number;
  suggestedBudget: number;
  latestMonthExpense: number;
  trendDeltaPercent: number;
  categoryBreakdown: CategorySmaBreakdown[];
}

const SHORT_PERSIAN_MONTHS = [
  'فرو',
  'ارد',
  'خرد',
  'تیر',
  'مرد',
  'شهر',
  'مهر',
  'آبا',
  'آذر',
  'دی',
  'بهم',
  'اسف',
];

export const buildExpenseForecastWithSMA = (
  transactions: FinancialTransaction[],
  windowSize: number = 3,
  language: AppLanguage = 'fa'
): ExpenseForecastResult => {
  const expenses = transactions.filter((t) => t.type === 'expense' && t.amount > 0);
  const today = getTodayPersian();

  if (expenses.length === 0) {
    const nextM = today.month === 12 ? 1 : today.month + 1;
    const nextY = today.month === 12 ? today.year + 1 : today.year;
    return {
      series: [],
      monthsWithData: 0,
      smaWindow: 0,
      nextMonthLabel: `${PERSIAN_MONTHS[nextM - 1]} ${toPersianDigits(nextY, language)}`,
      nextMonthForecast: 0,
      suggestedBudget: 0,
      latestMonthExpense: 0,
      trendDeltaPercent: 0,
      categoryBreakdown: [],
    };
  }

  const monthMap = new Map<
    number,
    { year: number; month: number; total: number; count: number }
  >();

  expenses.forEach((t) => {
    const parsed = parsePersianDate(t.date);
    const code = parsed.year * 100 + parsed.month;
    const existing = monthMap.get(code);
    if (existing) {
      existing.total += t.amount;
      existing.count += 1;
    } else {
      monthMap.set(code, {
        year: parsed.year,
        month: parsed.month,
        total: t.amount,
        count: 1,
      });
    }
  });

  const sortedCodes = Array.from(monthMap.keys()).sort((a, b) => a - b);
  const recentCodes = sortedCodes.slice(-6); // Show up to 6 recent actual months for clean readability

  const effectiveWindow = Math.min(Math.max(1, windowSize), recentCodes.length);

  const series: MonthlyExpensePoint[] = recentCodes.map((code, idx) => {
    const item = monthMap.get(code)!;
    const sliceStart = Math.max(0, idx - effectiveWindow + 1);
    const windowSlice = recentCodes.slice(sliceStart, idx + 1);
    const smaSum = windowSlice.reduce((sum, c) => sum + (monthMap.get(c)?.total || 0), 0);
    const smaVal = Math.round(smaSum / windowSlice.length);

    const monthName = PERSIAN_MONTHS[item.month - 1] || '';
    const shortMonth = SHORT_PERSIAN_MONTHS[item.month - 1] || monthName;
    const yearShort = toPersianDigits(String(item.year).slice(-2), language);

    return {
      monthCode: code,
      label: `${monthName} ${toPersianDigits(item.year, language)}`,
      shortLabel: `${shortMonth} ${yearShort}`,
      actualExpense: item.total,
      movingAverage: smaVal,
      forecastExpense: null,
      isForecast: false,
      transactionCount: item.count,
    };
  });

  // Simple Moving Average over the last N months (N = min(3, available months))
  const trailingCodes = sortedCodes.slice(-effectiveWindow);
  const trailingSum = trailingCodes.reduce(
    (sum, c) => sum + (monthMap.get(c)?.total || 0),
    0
  );
  const nextMonthForecast = Math.round(trailingSum / trailingCodes.length);

  // Round suggested budget cleanly to nearest 100,000 Toman for practical household budgeting
  const suggestedBudget =
    nextMonthForecast > 0 ? Math.ceil(nextMonthForecast / 100000) * 100000 : 0;

  const lastEntry = monthMap.get(sortedCodes[sortedCodes.length - 1])!;
  const latestMonthExpense = lastEntry.total;
  const prevEntry =
    sortedCodes.length >= 2 ? monthMap.get(sortedCodes[sortedCodes.length - 2]) : undefined;

  const trendDeltaPercent =
    prevEntry && prevEntry.total > 0
      ? Math.round(((nextMonthForecast - prevEntry.total) / prevEntry.total) * 100)
      : 0;

  const nextM = lastEntry.month === 12 ? 1 : lastEntry.month + 1;
  const nextY = lastEntry.month === 12 ? lastEntry.year + 1 : lastEntry.year;
  const nextMonthLabel = `${PERSIAN_MONTHS[nextM - 1]} ${toPersianDigits(nextY, language)}`;
  const nextShortLabel = `${SHORT_PERSIAN_MONTHS[nextM - 1]} ${toPersianDigits(String(nextY).slice(-2), language)}`;

  series.push({
    monthCode: nextY * 100 + nextM,
    label: `${nextMonthLabel} (${language === 'en' ? 'Forecast' : 'پیش‌بینی'})`,
    shortLabel: `${nextShortLabel}*`,
    actualExpense: null,
    movingAverage: nextMonthForecast,
    forecastExpense: nextMonthForecast,
    isForecast: true,
    transactionCount: 0,
  });

  // Top category breakdown using the same trailing SMA window
  const trailingCodeSet = new Set(trailingCodes);
  const categorySums: Record<string, number> = {};
  expenses.forEach((t) => {
    const parsed = parsePersianDate(t.date);
    const code = parsed.year * 100 + parsed.month;
    if (trailingCodeSet.has(code)) {
      categorySums[t.category] = (categorySums[t.category] || 0) + t.amount;
    }
  });

  const totalCategoryTrailing = Object.values(categorySums).reduce((s, v) => s + v, 0);
  const categoryBreakdown: CategorySmaBreakdown[] = Object.entries(categorySums)
    .map(([category, sum]) => ({
      category,
      averageAmount: Math.round(sum / trailingCodes.length),
      sharePercent:
        totalCategoryTrailing > 0 ? Math.round((sum / totalCategoryTrailing) * 100) : 0,
    }))
    .sort((a, b) => b.averageAmount - a.averageAmount)
    .slice(0, 4);

  return {
    series,
    monthsWithData: sortedCodes.length,
    smaWindow: effectiveWindow,
    nextMonthLabel,
    nextMonthForecast,
    suggestedBudget,
    latestMonthExpense,
    trendDeltaPercent,
    categoryBreakdown,
  };
};

export interface ComprehensiveForecastSummary {
  sma: ExpenseForecastResult;
  activeInstallmentsMonthly: number;
  unpaidBillsTotal: number;
  recurringMonthlyTotal: number;
  vehicleProjectedAverage: number;
  combinedProjectedTotal: number;
  recommendedBudget: number;
}

export const buildComprehensiveNextMonthForecast = (params: {
  transactions: FinancialTransaction[];
  installmentAmounts?: number[];
  unpaidBillAmounts?: number[];
  unpaidBillTitles?: string[];
  recurringTemplates?: RecurringTemplate[];
  vehicleLogCosts?: number[];
  windowSize?: number;
  language?: AppLanguage;
}): ComprehensiveForecastSummary => {
  const sma = buildExpenseForecastWithSMA(
    params.transactions,
    params.windowSize ?? 3,
    params.language ?? 'fa'
  );
  const activeInstallmentsMonthly = (params.installmentAmounts || []).reduce(
    (s, v) => s + Math.max(0, v || 0),
    0
  );
  const unpaidBillsTotal = (params.unpaidBillAmounts || []).reduce(
    (s, v) => s + Math.max(0, v || 0),
    0
  );

  const unpaidTitleSet = new Set(
    (params.unpaidBillTitles || []).map((t) => t.trim().toLowerCase()).filter(Boolean)
  );
  const recurringMonthlyTotal = (params.recurringTemplates || [])
    .filter((tpl) => tpl.isActive && (tpl.amount || 0) > 0)
    .reduce((sum, tpl) => {
      if (tpl.kind === 'bill' && unpaidTitleSet.has(tpl.title.trim().toLowerCase())) {
        return sum;
      }
      return sum + Math.max(0, Math.round(tpl.amount || 0));
    }, 0);

  const vehicleTotal = (params.vehicleLogCosts || []).reduce(
    (s, v) => s + Math.max(0, v || 0),
    0
  );
  const vehicleProjectedAverage =
    vehicleTotal > 0
      ? Math.round(vehicleTotal / Math.max(1, Math.min(3, sma.monthsWithData || 1)))
      : 0;

  // Avoid double counting if SMA already includes everything; treat active installments, unpaid bills & recurring templates cleanly
  const variableBaseline = sma.nextMonthForecast;
  const combinedProjectedTotal =
    variableBaseline + activeInstallmentsMonthly + unpaidBillsTotal + recurringMonthlyTotal;
  const recommendedBudget =
    combinedProjectedTotal > 0
      ? Math.ceil(combinedProjectedTotal / 100000) * 100000
      : 0;

  return {
    sma,
    activeInstallmentsMonthly,
    unpaidBillsTotal,
    recurringMonthlyTotal,
    vehicleProjectedAverage,
    combinedProjectedTotal,
    recommendedBudget,
  };
};

