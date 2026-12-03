import React, { useState, useEffect, useRef } from 'react';
import {
  Asset,
  FinancialTransaction,
  MonthlyBudget,
  FamilyMember,
  ExpenseCategory,
  TransactionType,
  BankCard,
  UserRole,
  InstallmentPlan,
  RecurringTemplate,
} from '../../types';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import { computeMonthlyInstallmentSummary } from '../../utils/expenseForecast';
import {
  Receipt,
  Plus,
  TrendingDown,
  TrendingUp,
  Search,
  Trash2,
  CreditCard,
  Sliders,
  Wallet,
  Edit2,
  PieChart as PieChartIcon,
  BarChart3,
  ArrowUp,
  ArrowDown,
  Minus as MinusIcon,
  Palette,
  AlertTriangle,
  FileSpreadsheet,
  Repeat,
  Power,
} from 'lucide-react';
import { useClickOutside } from '../../hooks/useClickOutside';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { CurrencyInput } from '../common/CurrencyInput';
import {
  getBankCardsByHome,
  addBankCard,
  updateBankCard,
  deleteBankCard,
  getBankNames,
  addBankName,
  deleteBankName,
  getCategoryColorsByHome,
  setCategoryColor,
  getActiveHome,
  getShoppingItemsByHome,
  getInventoryByHome,
  getUtilitiesByHome,
  getTasksByHome,
  getAssetsByHome,
  getAppLanguage,
} from '../../services/storageService';
import { exportHomeExcelReport } from '../../utils/exportReports';
import { getTodayPersian, parsePersianDate, PERSIAN_MONTHS } from '../../utils/persianDate';
import {
  CATEGORY_COLOR_PALETTE,
  DEFAULT_FINANCE_CATEGORY_COLORS,
} from '../../utils/theme';

interface FinanceModuleProps {
  homeId: string;
  transactions: FinancialTransaction[];
  budget?: MonthlyBudget;
  familyMembers: FamilyMember[];
  assets?: Asset[];
  installments?: InstallmentPlan[];
  recurringTemplates?: RecurringTemplate[];
  currentUserRole?: UserRole;
  onAddTransaction: (trx: Omit<FinancialTransaction, 'id'>) => void;
  onUpdateTransaction?: (trx: FinancialTransaction) => void;
  onDeleteTransaction: (trxId: string) => void;
  onUpdateBudget: (budget: MonthlyBudget) => void;
  onAddRecurringTemplate?: (tpl: Omit<RecurringTemplate, 'id' | 'createdAt'>) => void;
  onToggleRecurringTemplate?: (tpl: RecurringTemplate) => void;
  onDeleteRecurringTemplate?: (id: string) => void;
  onGenerateRecurringNow?: () => void;
}

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  utilities: 'قبوض و انشعابات',
  building_charge: 'شارژ و مدیریت ساختمان',
  maintenance: 'تعمیرات و نگهداری خانه',
  groceries: 'مواد غذایی و سوپرمارکت',
  household_goods: 'لوازم و ابزار منزل',
  internet_comms: 'اینترنت و ارتباطات',
  taxes_insurance: 'بیمه و عوارض',
  petty_cash_deposit: 'واریز به تنخواه',
  other: 'سایر مخارج متفرقه',
};

const EXPENSE_CATEGORY_KEYS: ExpenseCategory[] = [
  'utilities',
  'building_charge',
  'maintenance',
  'groceries',
  'household_goods',
  'internet_comms',
  'taxes_insurance',
  'other',
];

const INCOME_CATEGORY_KEYS: ExpenseCategory[] = ['petty_cash_deposit', 'other'];

const formatCardNumberInput = (raw: string): string => {
  const englishDigits = raw
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString())
    .replace(/\D/g, '')
    .slice(0, 16);
  const groups = englishDigits.match(/.{1,4}/g);
  return groups ? groups.join('-') : '';
};

export const FinanceModule: React.FC<FinanceModuleProps> = ({
  homeId,
  transactions,
  budget,
  familyMembers,
  assets,
  installments = [],
  recurringTemplates = [],
  currentUserRole = 'owner',
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onUpdateBudget,
  onAddRecurringTemplate,
  onToggleRecurringTemplate,
  onDeleteRecurringTemplate,
  onGenerateRecurringNow,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [bankCards, setBankCards] = useState<BankCard[]>(() => getBankCardsByHome(homeId));
  const [bankNames, setBankNames] = useState<string[]>(() => getBankNames());
  const [showAddBankInput, setShowAddBankInput] = useState(false);
  const [newBankNameInput, setNewBankNameInput] = useState('');
  const [categoryColors, setCategoryColorsState] = useState<Record<string, string>>(() => ({
    ...DEFAULT_FINANCE_CATEGORY_COLORS,
    ...getCategoryColorsByHome(homeId, 'finance'),
  }));
  const [colorPickerCatKey, setColorPickerCatKey] = useState<string | null>(null);
  const colorPickerRef = useRef<HTMLDivElement>(null);

  useClickOutside([colorPickerRef], colorPickerCatKey !== null, () => {
    setColorPickerCatKey(null);
  });

  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<FinancialTransaction | null>(null);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [recForm, setRecForm] = useState({
    title: '',
    category: 'building_charge' as ExpenseCategory,
    amount: 0,
    dayOfMonth: 1,
    notes: '',
    autoGenerate: true,
  });
  const [isBankCardManagerOpen, setIsBankCardManagerOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<BankCard | null>(null);
  const [trxToDelete, setTrxToDelete] = useState<FinancialTransaction | null>(null);
  const [pendingOverdraft, setPendingOverdraft] = useState<{
    payload: Omit<FinancialTransaction, 'id'>;
    editingTarget?: FinancialTransaction | null;
    currentBalance: number;
    deficit: number;
  } | null>(null);

  const [focusedField, setFocusedField] = useState<string | null>(null);

  // Bank Card Form State
  const [cardForm, setCardForm] = useState<{
    bankName: string;
    cardNumber: string;
    ownerSelection: string; // member name or '__other__'
    customOwnerNote: string;
  }>({
    bankName: bankNames[0] || 'بانک ملی ایران',
    cardNumber: '',
    ownerSelection: familyMembers[0]?.name || '__other__',
    customOwnerNote: '',
  });

  // Transaction Form State
  const [formData, setFormData] = useState<Partial<FinancialTransaction>>({
    title: '',
    type: 'expense',
    category: 'groceries',
    amount: 0,
    date: getTodayPersian().str,
    paidByMemberId: familyMembers[0]?.id || '',
    paymentMethod: 'card',
    bankCardId: bankCards[0]?.id || '',
    notes: '',
  });

  const [budgetLimitInput, setBudgetLimitInput] = useState<number>(
    budget?.totalAllocated || 0
  );
  const [budgetError, setBudgetError] = useState<string | null>(null);

  useEffect(() => {
    setBankCards(getBankCardsByHome(homeId));
    setCategoryColorsState({
      ...DEFAULT_FINANCE_CATEGORY_COLORS,
      ...getCategoryColorsByHome(homeId, 'finance'),
    });
  }, [homeId]);

  useEffect(() => {
    setBudgetLimitInput(budget?.totalAllocated || 0);
  }, [budget?.totalAllocated, homeId]);

  const handleOpenAdd = () => {
    setEditingTransaction(null);
    setPendingOverdraft(null);
    setFormData({
      title: '',
      type: 'expense',
      category: 'groceries',
      amount: 0,
      date: getTodayPersian().str,
      paidByMemberId: familyMembers[0]?.id || '',
      paymentMethod: 'card',
      bankCardId: bankCards[0]?.id || '',
      notes: '',
    });
    setIsAddModalOpen(true);
  };

  const handleOpenEditTransaction = (trx: FinancialTransaction) => {
    setEditingTransaction(trx);
    setPendingOverdraft(null);
    setFormData({
      title: trx.title,
      type: trx.type,
      category: trx.category,
      amount: trx.amount,
      date: trx.date,
      paidByMemberId: trx.paidByMemberId || familyMembers[0]?.id || '',
      paymentMethod: trx.paymentMethod,
      bankCardId: trx.bankCardId || '',
      notes: trx.notes || '',
    });
    setIsAddModalOpen(true);
  };

  const commitTransaction = (
    payload: Omit<FinancialTransaction, 'id'>,
    editingTarget?: FinancialTransaction | null
  ) => {
    if (editingTarget && onUpdateTransaction) {
      onUpdateTransaction({
        ...editingTarget,
        ...payload,
      });
    } else {
      onAddTransaction(payload);
    }
    setPendingOverdraft(null);
    setEditingTransaction(null);
    setIsAddModalOpen(false);
  };

  const handleSaveTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title?.trim() || !formData.amount) return;

    const payer = familyMembers.find((m) => m.id === formData.paidByMemberId);
    const selectedCard = bankCards.find((c) => c.id === formData.bankCardId);
    const payload: Omit<FinancialTransaction, 'id'> = {
      homeId,
      title: formData.title.trim(),
      type: (formData.type as TransactionType) || 'expense',
      category: (formData.category as ExpenseCategory) || 'other',
      amount: Math.max(0, Number(formData.amount) || 0),
      date: formData.date || getTodayPersian().str,
      paidByMemberId: formData.paidByMemberId || undefined,
      paidByMemberName: payer?.name || 'صندوق مشترک خانه',
      paymentMethod: (formData.paymentMethod as any) || 'card',
      bankCardId: selectedCard?.id,
      bankCardTitle: selectedCard ? `${selectedCard.bankName} (${selectedCard.cardNumber})` : undefined,
      notes: formData.notes?.trim() || undefined,
    };

    // Check petty-cash overdraft for expenses
    if (payload.type === 'expense') {
      const currentIncomes = transactions
        .filter((t) => t.type === 'income')
        .reduce((sum, t) => sum + t.amount, 0);
      const currentExpenses = transactions
        .filter((t) => t.type === 'expense')
        .reduce((sum, t) => sum + t.amount, 0);
      const previousExpenseCredit =
        editingTransaction && editingTransaction.type === 'expense'
          ? editingTransaction.amount
          : 0;
      const availableBalance = currentIncomes - currentExpenses + previousExpenseCredit;

      if (payload.amount > availableBalance) {
        setPendingOverdraft({
          payload,
          editingTarget: editingTransaction,
          currentBalance: availableBalance,
          deficit: payload.amount - availableBalance,
        });
        return;
      }
    }

    commitTransaction(payload, editingTransaction);
  };

  const handleOpenBudgetModal = () => {
    setBudgetLimitInput(budget?.totalAllocated || 0);
    setBudgetError(null);
    setIsBudgetModalOpen(true);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const safeLimit = Math.max(0, Number(budgetLimitInput) || 0);
    if (safeLimit <= 0) {
      setBudgetError('لطفاً مبلغ سقف بودجه را بیشتر از صفر وارد کنید.');
      return;
    }
    const todayInfo = getTodayPersian();
    if (budget) {
      onUpdateBudget({
        ...budget,
        totalAllocated: safeLimit,
      });
    } else {
      onUpdateBudget({
        id: `bgt_${homeId}_${Date.now()}`,
        homeId,
        month: `${PERSIAN_MONTHS[todayInfo.month - 1]} ${toPersianDigits(todayInfo.year)}`,
        totalAllocated: safeLimit,
        spentAmount: 0,
      });
    }
    setBudgetError(null);
    setIsBudgetModalOpen(false);
  };

  const handleChangeCategoryColor = (catKey: string, hexColor: string) => {
    setCategoryColor(homeId, 'finance', catKey, hexColor);
    setCategoryColorsState((prev) => ({ ...prev, [catKey]: hexColor }));
    setColorPickerCatKey(null);
  };

  // Bank Card CRUD Handlers
  const handleSaveCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardForm.bankName || !cardForm.cardNumber) return;

    const isOther = cardForm.ownerSelection === '__other__';
    const resolvedOwnerName = isOther
      ? cardForm.customOwnerNote.trim() || 'سایر (شخص دیگر)'
      : cardForm.ownerSelection;

    if (editingCard) {
      updateBankCard({
        ...editingCard,
        bankName: cardForm.bankName,
        cardNumber: cardForm.cardNumber,
        ownerName: resolvedOwnerName,
        ownerType: isOther ? 'other' : 'member',
        ownerNote: isOther ? cardForm.customOwnerNote.trim() : undefined,
      });
      setEditingCard(null);
    } else {
      addBankCard({
        homeId,
        bankName: cardForm.bankName,
        cardNumber: cardForm.cardNumber,
        ownerName: resolvedOwnerName,
        ownerType: isOther ? 'other' : 'member',
        ownerNote: isOther ? cardForm.customOwnerNote.trim() : undefined,
        color: 'from-stone-900 to-stone-800',
      });
    }
    setBankCards(getBankCardsByHome(homeId));
    setCardForm({
      bankName: bankNames[0] || 'بانک ملی ایران',
      cardNumber: '',
      ownerSelection: familyMembers[0]?.name || '__other__',
      customOwnerNote: '',
    });
  };

  const handleAddNewBank = () => {
    if (!newBankNameInput.trim()) return;
    addBankName(newBankNameInput.trim());
    const updated = getBankNames();
    setBankNames(updated);
    setCardForm({ ...cardForm, bankName: newBankNameInput.trim() });
    setNewBankNameInput('');
    setShowAddBankInput(false);
  };

  const handleDeleteCard = (cardId: string) => {
    deleteBankCard(cardId);
    setBankCards(getBankCardsByHome(homeId));
  };

  // Calculations
  const expenseTransactions = transactions.filter((t) => t.type === 'expense');
  const totalExpenses = expenseTransactions.reduce((sum, t) => sum + t.amount, 0);

  const totalIncomes = transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  // Group expenses by Jalali month for monthly budget comparison & multi-month forecasting
  const monthMap = new Map<number, { year: number; month: number; label: string; total: number }>();
  const categoryMonthSums: Record<string, Record<number, number>> = {};

  expenseTransactions.forEach((t) => {
    const parsed = parsePersianDate(t.date);
    const monthCode = parsed.year * 100 + parsed.month;
    const label = `${PERSIAN_MONTHS[parsed.month - 1] || ''} ${toPersianDigits(parsed.year)}`;

    const prev = monthMap.get(monthCode);
    if (prev) {
      prev.total += t.amount;
    } else {
      monthMap.set(monthCode, { year: parsed.year, month: parsed.month, label, total: t.amount });
    }

    if (!categoryMonthSums[t.category]) {
      categoryMonthSums[t.category] = {};
    }
    categoryMonthSums[t.category][monthCode] =
      (categoryMonthSums[t.category][monthCode] || 0) + t.amount;
  });

  const sortedMonthCodes = Array.from(monthMap.keys()).sort((a, b) => a - b);

  // Monthly Income vs Expense Cashflow BarChart data
  const cashflowMonthMap = new Map<
    number,
    { monthCode: number; label: string; income: number; expense: number }
  >();
  transactions.forEach((t) => {
    const parsed = parsePersianDate(t.date);
    const monthCode = parsed.year * 100 + parsed.month;
    const label = `${PERSIAN_MONTHS[parsed.month - 1] || ''} ${toPersianDigits(parsed.year)}`;
    const existing = cashflowMonthMap.get(monthCode) || {
      monthCode,
      label,
      income: 0,
      expense: 0,
    };
    if (t.type === 'income') {
      existing.income += t.amount;
    } else {
      existing.expense += t.amount;
    }
    cashflowMonthMap.set(monthCode, existing);
  });
  const todayPersian = getTodayPersian();
  const currentJalaliMonthCode = todayPersian.year * 100 + todayPersian.month;
  const currentJalaliMonthLabel = `${PERSIAN_MONTHS[todayPersian.month - 1] || ''} ${toPersianDigits(todayPersian.year)}`;
  const installmentSummary = computeMonthlyInstallmentSummary(installments);

  if (installmentSummary.pendingMonthlyCommitment > 0) {
    const curCash = cashflowMonthMap.get(currentJalaliMonthCode) || {
      monthCode: currentJalaliMonthCode,
      label: currentJalaliMonthLabel,
      income: 0,
      expense: 0,
    };
    curCash.expense += installmentSummary.pendingMonthlyCommitment;
    cashflowMonthMap.set(currentJalaliMonthCode, curCash);
  }

  const monthlyCashflowData = Array.from(cashflowMonthMap.values()).sort(
    (a, b) => a.monthCode - b.monthCode
  );
  const latestMonthCode = sortedMonthCodes[sortedMonthCodes.length - 1];
  const latestMonthInfo = latestMonthCode ? monthMap.get(latestMonthCode) : undefined;

  const currentMonthRecordedExpenses = monthMap.get(currentJalaliMonthCode)?.total || 0;
  const currentMonthExpensesWithInstallments =
    currentMonthRecordedExpenses + installmentSummary.pendingMonthlyCommitment;
  const totalExpensesWithCommitments =
    totalExpenses + installmentSummary.pendingMonthlyCommitment;

  const latestMonthExpenses =
    currentMonthExpensesWithInstallments > 0 || !latestMonthInfo
      ? currentMonthExpensesWithInstallments
      : latestMonthInfo.total;

  const baseForecastYear = latestMonthInfo ? latestMonthInfo.year : todayPersian.year;
  const baseForecastMonth = latestMonthInfo ? latestMonthInfo.month : todayPersian.month;
  const nextMonth = baseForecastMonth === 12 ? 1 : baseForecastMonth + 1;
  const nextYear = baseForecastMonth === 12 ? baseForecastYear + 1 : baseForecastYear;
  const nextMonthLabel = `${PERSIAN_MONTHS[nextMonth - 1]} ${toPersianDigits(nextYear)}`;

  const allocatedBudget = budget?.totalAllocated || 0;
  const spentPercent =
    allocatedBudget > 0 ? Math.min(100, Math.round((latestMonthExpenses / allocatedBudget) * 100)) : 0;

  // Category breakdown calculation
  const categoryTotals: Record<string, number> = {};
  expenseTransactions.forEach((t) => {
    categoryTotals[t.category] = (categoryTotals[t.category] || 0) + t.amount;
  });

  const CHART_COLORS = [
    '#dc2626', // red-600
    '#b45309', // amber-700
    '#2563eb', // blue-600
    '#059669', // emerald-600
    '#7c3aed', // violet-600
    '#ea580c', // orange-600
    '#0d9488', // teal-600
    '#64748b', // slate-500
  ];

  const pieChartData = Object.entries(CATEGORY_LABELS)
    .map(([key, label]) => ({
      key,
      name: label,
      value: categoryTotals[key] || 0,
      color: categoryColors[key] || DEFAULT_FINANCE_CATEGORY_COLORS[key] || '#475569',
    }))
    .filter((item) => item.value > 0);

  // Per-Category Monthly Average & Next-Month Forecast
  const monthsCount = Math.max(1, sortedMonthCodes.length);
  const categoryForecasts = (Object.entries(CATEGORY_LABELS) as [ExpenseCategory, string][])
    .map(([key, label]) => {
      const total = categoryTotals[key] || 0;
      if (total <= 0) return null;

      const monthlySeries = sortedMonthCodes.map((mc) => categoryMonthSums[key]?.[mc] || 0);
      const activeMonthsForCat = monthlySeries.filter((v) => v > 0).length || 1;
      const monthlyAverage = Math.round(total / monthsCount);

      let forecastAmount = monthlyAverage;
      let deltaPct = 0;

      if (sortedMonthCodes.length >= 2) {
        let weightedSum = 0;
        let weightTotal = 0;
        monthlySeries.forEach((val, i) => {
          const weight = i + 1;
          weightedSum += val * weight;
          weightTotal += weight;
        });
        const weightedAvg = weightedSum / weightTotal;
        const latestVal = monthlySeries[monthlySeries.length - 1];
        const prevValues = monthlySeries.slice(0, -1).filter((v) => v > 0);
        const prevAvg =
          prevValues.length > 0
            ? prevValues.reduce((s, v) => s + v, 0) / prevValues.length
            : weightedAvg;

        if (latestVal > 0 && prevAvg > 0) {
          const rawRatio = (latestVal - prevAvg) / prevAvg;
          const clampedRatio = Math.max(-0.2, Math.min(0.25, rawRatio));
          forecastAmount = Math.max(0, Math.round(weightedAvg * (1 + clampedRatio * 0.35)));
          deltaPct = Math.round(rawRatio * 100);
        } else {
          forecastAmount = Math.round(weightedAvg);
        }
      }

      const trend: 'up' | 'down' | 'stable' =
        deltaPct >= 4 ? 'up' : deltaPct <= -4 ? 'down' : 'stable';

      return {
        key,
        name: label,
        shortName: label.split(' ')[0] + (label.split(' ')[1] ? ' ' + label.split(' ')[1] : ''),
        total,
        activeMonthsForCat,
        monthlyAverage,
        forecastAmount,
        trend,
        deltaPct,
        color: categoryColors[key] || DEFAULT_FINANCE_CATEGORY_COLORS[key] || '#475569',
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.forecastAmount - a.forecastAmount);

  const totalMonthlyAverage = categoryForecasts.reduce((sum, c) => sum + c.monthlyAverage, 0);
  const totalNextMonthForecast = categoryForecasts.reduce((sum, c) => sum + c.forecastAmount, 0);
  const forecastDiffFromBudget = totalNextMonthForecast - allocatedBudget;

  const handleApplyForecastToBudget = () => {
    if (totalNextMonthForecast <= 0) return;
    // Round up cleanly to nearest 100,000 Toman
    const suggested = Math.ceil(totalNextMonthForecast / 100000) * 100000;
    if (budget) {
      onUpdateBudget({ ...budget, totalAllocated: suggested });
    } else {
      onUpdateBudget({
        id: `bgt_${Date.now()}`,
        homeId,
        month: `${PERSIAN_MONTHS[nextMonth - 1]} ${toPersianDigits(nextYear)}`,
        totalAllocated: suggested,
        spentAmount: latestMonthExpenses,
      });
    }
  };

  const filteredTransactions = transactions.filter((t) => {
    const matchesSearch =
      t.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.paidByMemberName && t.paidByMemberName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (t.bankCardTitle && t.bankCardTitle.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesCategory =
      selectedCategory === 'all' || t.category === selectedCategory;

    const matchesType =
      selectedType === 'all' || t.type === selectedType;

    return matchesSearch && matchesCategory && matchesType;
  });

  const buildExportPayload = () => {
    const activeHome = getActiveHome() || {
      id: homeId,
      name: 'خانه‌یار',
      type: 'apartment' as const,
      city: '',
      address: '',
      areaSqm: 0,
      image: '',
      ownerId: '',
      ownerName: '',
      userRole: currentUserRole,
      createdAt: new Date().toISOString(),
    };
    return {
      home: activeHome,
      language: getAppLanguage(),
      transactions,
      budget,
      utilities: getUtilitiesByHome(homeId),
      shoppingItems: getShoppingItemsByHome(homeId),
      inventoryItems: getInventoryByHome(homeId),
      tasks: getTasksByHome(homeId),
      assets: assets ?? getAssetsByHome(homeId),
    };
  };

  const expenseTemplates = recurringTemplates.filter((t) => t.kind === 'expense');

  const handleSaveRecurringExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recForm.title.trim() || !onAddRecurringTemplate) return;
    onAddRecurringTemplate({
      homeId,
      kind: 'expense',
      title: recForm.title.trim(),
      category: recForm.category,
      amount: Math.max(0, Number(recForm.amount) || 0),
      dayOfMonth: Math.min(29, Math.max(1, Number(recForm.dayOfMonth) || 1)),
      notes: recForm.notes.trim() || undefined,
      isActive: true,
      autoGenerate: recForm.autoGenerate,
    });
    setRecForm({
      title: '',
      category: 'building_charge',
      amount: 0,
      dayOfMonth: 1,
      notes: '',
      autoGenerate: true,
    });
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Top Banner & Summary Card */}
      <div className="hy-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span>مدیریت مالی خانه</span>
            <span aria-hidden="true">·</span>
            <span>{toPersianDigits(new Date().toLocaleDateString('fa-IR', { month: 'long', year: 'numeric' }))}</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            درآمدها، مخارج و سقف بودجه خانواده
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            گردش مالی شفاف، سرفصل کارت‌های بانکی و خروجی اکسل
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => exportHomeExcelReport(buildExportPayload())}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer"
            title="دانلود فایل اکسل گزارش مالی و خانه"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>خروجی اکسل</span>
          </button>

          {onAddRecurringTemplate && (
            <button
              type="button"
              onClick={() => setIsRecurringModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[var(--hy-text)] bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] border border-[var(--hy-border)] rounded-xl transition-colors cursor-pointer"
              title="ثبت و مدیریت هزینه‌های تکرارشونده ماهانه"
            >
              <Repeat className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
              <span>هزینه‌های تکرارشونده ({toPersianDigits(expenseTemplates.length)})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsBankCardManagerOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[var(--hy-text)] bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] border border-[var(--hy-border)] rounded-xl transition-colors cursor-pointer"
            title="مشاهده و مدیریت کارت‌ها و حساب‌های بانکی خانه"
          >
            <Wallet className="w-3.5 h-3.5 text-[var(--hy-text-muted)]" />
            <span>کارت‌ها ({toPersianDigits(bankCards.length)})</span>
          </button>

          {isAdminOrOwner && (
            <button
              type="button"
              onClick={handleOpenBudgetModal}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--hy-text)] bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] border border-[var(--hy-border)] rounded-xl transition-colors cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>تنظیم بودجه</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenAdd}
            className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>ثبت هزینه یا واریز جدید</span>
          </button>
        </div>
      </div>

      {/* KPI Cards: Total Expenses & Installments, Budget Balance, Incomes */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Expenses + Active Monthly Installments */}
        <div className="p-4 rounded-xl bg-red-50/75 border border-red-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-red-700 font-semibold">
            <span>مجموع مخارج و تعهدات ماهانه</span>
            <TrendingDown className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-xl font-black text-red-700 tabular-nums">
            - {formatCurrency(totalExpensesWithCommitments)}
          </div>
          <div className="text-[11px] text-red-700/85 tabular-nums">
            {installmentSummary.totalMonthlyCommitment > 0
              ? `شامل ${formatCurrency(installmentSummary.totalMonthlyCommitment)} تعهد اقساط ماهانه`
              : 'شامل خوراک، قبوض، شارژ، اقلام و تعمیرات'}
          </div>
        </div>

        {/* Budget Status */}
        <div className="hy-card p-4 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--hy-text-muted)]">
            <span>سقف بودجه مصوب ماه</span>
            <span className="font-semibold text-[var(--hy-text)] tabular-nums">
              {toPersianDigits(spentPercent)}٪
            </span>
          </div>
          <div className="text-xl font-bold text-[var(--hy-text)] tabular-nums">
            {formatCurrency(allocatedBudget)}
          </div>
          <div className="w-full bg-[var(--hy-surface-muted)] rounded-full h-1.5 overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${spentPercent}%`,
                backgroundColor: spentPercent > 90 ? '#dc2626' : 'var(--hy-primary)',
              }}
            />
          </div>
          <div className="text-[11px] text-[var(--hy-text-muted)] tabular-nums">
            مصرف و تعهد {currentJalaliMonthLabel}: {formatCurrency(latestMonthExpenses)}
          </div>
        </div>

        {/* Incomes & Contributions */}
        <div className="p-4 rounded-xl bg-emerald-50/75 border border-emerald-200 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-emerald-800 font-semibold">
            <span>واریزی و تنخواه مشترک</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-emerald-700 tabular-nums">
            + {formatCurrency(totalIncomes)}
          </div>
          <div className="text-[11px] text-emerald-700/85 tabular-nums">
            مانده تنخواه: {formatCurrency(totalIncomes - totalExpenses)}
          </div>
        </div>
      </div>

      {/* Compact Side-by-Side Analytical Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: Monthly Side-by-Side Slim Bar Chart (Income vs Expense) */}
        <div className="hy-card p-4 rounded-2xl space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--hy-border)]">
            <div className="flex items-center gap-2 min-w-0">
              <BarChart3 className="w-4 h-4 text-emerald-600 shrink-0" />
              <h3 className="font-bold text-[var(--hy-text)] text-xs sm:text-sm truncate">
                درآمدها در برابر مخارج (ماه‌به‌ماه)
              </h3>
            </div>
            <div className="flex items-center gap-2.5 text-[10px] font-semibold shrink-0">
              <span className="flex items-center gap-1 text-emerald-700">
                <span className="w-2 h-2 rounded-xs bg-emerald-600 inline-block" />
                درآمد
              </span>
              <span className="flex items-center gap-1 text-rose-700">
                <span className="w-2 h-2 rounded-xs bg-rose-600 inline-block" />
                هزینه
              </span>
            </div>
          </div>

          {monthlyCashflowData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-[var(--hy-text-subtle)]">
              پس از ثبت درآمد یا هزینه، نمودار مقایسه‌ای ماهانه نمایش داده می‌شود.
            </div>
          ) : (
            <div className="h-48 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={monthlyCashflowData}
                  barSize={9}
                  barGap={4}
                  barCategoryGap="24%"
                  margin={{ top: 8, right: 8, left: 0, bottom: 2 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--hy-border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: 'var(--hy-text-muted)', fontFamily: 'Vazirmatn, sans-serif' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) =>
                      v >= 1000000
                        ? `${toPersianDigits((v / 1000000).toFixed(1))}م`
                        : toPersianDigits(Math.round(v / 1000))
                    }
                    tick={{ fontSize: 10, fill: 'var(--hy-text-subtle)', fontFamily: 'Vazirmatn, sans-serif' }}
                    axisLine={false}
                    tickLine={false}
                    width={38}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatCurrency(Number(value) || 0),
                      String(name),
                    ]}
                    contentStyle={{
                      direction: 'rtl',
                      fontFamily: 'Vazirmatn, sans-serif',
                      fontSize: '11px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--hy-surface-elevated)',
                      border: '1px solid var(--hy-border-strong)',
                      color: 'var(--hy-text)',
                      boxShadow: 'var(--hy-shadow)',
                    }}
                  />
                  <Bar
                    dataKey="income"
                    name="واریز به تنخواه"
                    fill="#10b981"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="expense"
                    name="مخارج"
                    fill="#ef4444"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Chart 2: Compact Category Breakdown + Editable Color Swatches */}
        <div className="hy-card p-4 rounded-2xl space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-[var(--hy-border)]">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-[var(--hy-primary)]" />
              <h3 className="font-bold text-[var(--hy-text)] text-xs sm:text-sm">
                تفکیک مخارج بر اساس دسته‌بندی
              </h3>
            </div>
            <span className="text-[11px] text-[var(--hy-text-subtle)]">کل مخارج</span>
          </div>

          {pieChartData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-[var(--hy-text-subtle)]">
              هنوز هیچ هزینه‌ای برای نمایش نمودار ثبت نشده است.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div className="sm:col-span-5 h-48 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={38}
                      outerRadius={66}
                      paddingAngle={3}
                    >
                      {pieChartData.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} stroke="var(--hy-surface)" strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown) => [formatCurrency(Number(value) || 0), 'مبلغ']}
                      contentStyle={{
                        direction: 'rtl',
                        fontFamily: 'Vazirmatn, sans-serif',
                        fontSize: '11px',
                        borderRadius: '10px',
                        backgroundColor: 'var(--hy-surface-elevated)',
                        border: '1px solid var(--hy-border-strong)',
                        color: 'var(--hy-text)',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div ref={colorPickerRef} className="sm:col-span-7 space-y-1.5 max-h-48 overflow-y-auto pl-0.5">
                {pieChartData.map((item) => {
                  const pct = totalExpenses > 0 ? Math.round((item.value / totalExpenses) * 100) : 0;
                  const isPickingColor = colorPickerCatKey === item.key && isAdminOrOwner;
                  return (
                    <div
                      key={item.key}
                      className="p-2 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {isAdminOrOwner ? (
                            <button
                              type="button"
                              onClick={() =>
                                setColorPickerCatKey(isPickingColor ? null : item.key)
                              }
                              title="تغییر رنگ دسته‌بندی"
                              className="w-3.5 h-3.5 rounded-sm border border-black/15 shrink-0 cursor-pointer flex items-center justify-center"
                              style={{ backgroundColor: item.color }}
                            >
                              <Palette className="w-2 h-2 text-[#FFFFFF]" />
                            </button>
                          ) : (
                            <span
                              className="w-3 h-3 rounded-sm border border-black/10 shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                          )}
                          <span className="text-[var(--hy-text)] font-semibold text-[11px] truncate">
                            {item.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                          <span className="text-[10px] text-[var(--hy-text-subtle)]">
                            {toPersianDigits(pct)}٪
                          </span>
                          <span className="font-bold text-rose-600 text-[11px]">
                            {formatCurrency(item.value)}
                          </span>
                        </div>
                      </div>

                      {isPickingColor && (
                        <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[var(--hy-border)]">
                          {CATEGORY_COLOR_PALETTE.map((swatch) => (
                            <button
                              key={swatch.hex}
                              type="button"
                              title={swatch.labelFa}
                              onClick={() => handleChangeCategoryColor(item.key, swatch.hex)}
                              className={`w-4 h-4 rounded-full cursor-pointer border transition-transform hover:scale-110 ${
                                item.color === swatch.hex
                                  ? 'border-[var(--hy-text)] scale-110'
                                  : 'border-white'
                              }`}
                              style={{ backgroundColor: swatch.hex }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact Historical Expense Average & Next-Month Forecast Section */}
      <div className="hy-card p-4 sm:p-5 rounded-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--hy-border)]">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--hy-primary)]" />
              <h3 className="font-bold text-[var(--hy-text)] text-xs sm:text-sm">
                پیش‌بینی هزینه‌های ماه آینده ({nextMonthLabel})
              </h3>
            </div>
            <p className="text-[11px] text-[var(--hy-text-muted)] mt-0.5">
              میانگین {toPersianDigits(monthsCount)} ماه اخیر و برآورد هوشمند با وزن‌دهی روند تغییرات
            </p>
          </div>

          {isAdminOrOwner && totalNextMonthForecast > 0 && (
            <button
              type="button"
              onClick={handleApplyForecastToBudget}
              className="hy-btn-soft px-3 py-1.5 text-[11px] font-semibold border border-[var(--hy-primary-soft-border)] rounded-xl transition-colors cursor-pointer shrink-0"
            >
              تنظیم بودجه بر اساس پیش‌بینی
            </button>
          )}
        </div>

        {categoryForecasts.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--hy-text-subtle)]">
            برای محاسبه میانگین و پیش‌بینی ماه آینده، حداقل یک هزینه ثبت کنید.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                <div className="text-[11px] text-[var(--hy-text-muted)]">میانگین مخارج ماهانه</div>
                <div className="text-sm sm:text-base font-bold text-[var(--hy-text)] tabular-nums mt-0.5">
                  {formatCurrency(totalMonthlyAverage)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[var(--hy-primary-soft)] border border-[var(--hy-primary-soft-border)]">
                <div className="text-[11px] text-[var(--hy-primary)] font-semibold">
                  برآورد هزینه {nextMonthLabel}
                </div>
                <div className="text-sm sm:text-base font-black text-[var(--hy-primary)] tabular-nums mt-0.5">
                  {formatCurrency(totalNextMonthForecast)}
                </div>
              </div>

              <div
                className={`p-3 rounded-xl border ${
                  allocatedBudget <= 0
                    ? 'bg-[var(--hy-surface-muted)] border-[var(--hy-border)]'
                    : forecastDiffFromBudget > 0
                      ? 'bg-rose-50/70 border-rose-200'
                      : 'bg-emerald-50/70 border-emerald-200'
                }`}
              >
                <div
                  className={`text-[11px] font-semibold ${
                    allocatedBudget <= 0
                      ? 'text-[var(--hy-text-muted)]'
                      : forecastDiffFromBudget > 0
                        ? 'text-rose-800'
                        : 'text-emerald-800'
                  }`}
                >
                  نسبت به بودجه مصوب
                </div>
                <div
                  className={`text-sm sm:text-base font-bold tabular-nums mt-0.5 ${
                    allocatedBudget <= 0
                      ? 'text-[var(--hy-text-subtle)]'
                      : forecastDiffFromBudget > 0
                        ? 'text-rose-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {allocatedBudget <= 0
                    ? 'بودجه تعیین نشده'
                    : forecastDiffFromBudget > 0
                      ? `${formatCurrency(forecastDiffFromBudget)} مازاد`
                      : `${formatCurrency(Math.abs(forecastDiffFromBudget))} صرفه‌جویی`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              <div className="lg:col-span-6 h-48 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={categoryForecasts}
                    barSize={9}
                    barGap={4}
                    barCategoryGap="24%"
                    margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--hy-border)" vertical={false} />
                    <XAxis
                      dataKey="shortName"
                      tick={{ fontSize: 10, fill: 'var(--hy-text-muted)', fontFamily: 'Vazirmatn, sans-serif' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) =>
                        v >= 1000000
                          ? `${toPersianDigits((v / 1000000).toFixed(1))}م`
                          : toPersianDigits(Math.round(v / 1000))
                      }
                      tick={{ fontSize: 10, fill: 'var(--hy-text-subtle)', fontFamily: 'Vazirmatn, sans-serif' }}
                      axisLine={false}
                      tickLine={false}
                      width={38}
                    />
                    <Tooltip
                      formatter={(value: unknown, name: unknown) => [
                        formatCurrency(Number(value) || 0),
                        String(name),
                      ]}
                      contentStyle={{
                        direction: 'rtl',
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
                    <Bar
                      dataKey="monthlyAverage"
                      name="میانگین ماهانه"
                      fill="#78716c"
                      radius={[3, 3, 0, 0]}
                    />
                    <Bar
                      dataKey="forecastAmount"
                      name="پیش‌بینی ماه آینده"
                      fill="var(--hy-primary)"
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="lg:col-span-6 space-y-2 max-h-48 overflow-y-auto pl-0.5">
                {categoryForecasts.map((item) => (
                  <div
                    key={item.key}
                    className="p-2.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-bold text-[var(--hy-text)] text-[11px] truncate">{item.name}</span>
                        <span
                          className={`inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            item.trend === 'up'
                              ? 'bg-rose-50 text-rose-700'
                              : item.trend === 'down'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-[var(--hy-surface)] text-[var(--hy-text-muted)]'
                          }`}
                        >
                          {item.trend === 'up' && <ArrowUp className="w-2.5 h-2.5" />}
                          {item.trend === 'down' && <ArrowDown className="w-2.5 h-2.5" />}
                          {item.trend === 'stable' && <MinusIcon className="w-2.5 h-2.5" />}
                          <span>
                            {item.trend === 'up'
                              ? `${toPersianDigits(Math.abs(item.deltaPct))}٪+`
                              : item.trend === 'down'
                                ? `${toPersianDigits(Math.abs(item.deltaPct))}٪-`
                                : 'پایدار'}
                          </span>
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--hy-text-muted)] mt-0.5 tabular-nums">
                        میانگین: {formatCurrency(item.monthlyAverage)}
                      </div>
                    </div>

                    <div className="text-left shrink-0">
                      <div className="text-[10px] text-[var(--hy-text-subtle)]">پیش‌بینی</div>
                      <div className="font-black text-[var(--hy-primary)] text-[11px] tabular-nums">
                        {formatCurrency(item.forecastAmount)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="hy-card p-4 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[var(--hy-text-subtle)] absolute right-3 top-2.5" />
          <input
            type="text"
            placeholder="جستجوی عنوان هزینه، پرداخت‌کننده یا کارت..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="hy-input w-full pr-9 pl-3 py-2 text-xs rounded-lg"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="hy-input px-3 py-1.5 text-xs rounded-lg cursor-pointer"
          >
            <option value="all">همه تراکنش‌ها</option>
            <option value="expense">فقط برداشت‌ها و هزینه‌ها</option>
            <option value="income">فقط واریزی‌ها به تنخواه</option>
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="hy-input px-3 py-1.5 text-xs rounded-lg cursor-pointer"
          >
            <option value="all">همه دسته‌ها</option>
            {Object.entries(CATEGORY_LABELS).map(([catKey, label]) => (
              <option key={catKey} value={catKey}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="hy-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-[var(--hy-surface-muted)] border-b border-[var(--hy-border)] text-[var(--hy-text-muted)] font-semibold">
              <tr>
                <th className="py-3 px-4">شرح تراکنش</th>
                <th className="py-3 px-4">دسته‌بندی</th>
                <th className="py-3 px-4">مبلغ (تومان)</th>
                <th className="py-3 px-4">کارت / حساب بانکی</th>
                <th className="py-3 px-4">پرداخت‌کننده</th>
                <th className="py-3 px-4">تاریخ</th>
                <th className="py-3 px-4 text-center">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hy-border)]">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-stone-400">
                    هیچ تراکنشی یافت نشد.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((trx) => {
                  const isExpense = trx.type === 'expense';
                  return (
                    <tr
                      key={trx.id}
                      className={`transition-colors ${
                        isExpense ? 'hover:bg-red-50/20' : 'hover:bg-emerald-50/20'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-stone-900">{trx.title}</div>
                        {trx.notes && (
                          <div className="text-[11px] text-stone-400 truncate max-w-xs">
                            {trx.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-stone-600">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor:
                                categoryColors[trx.category] ||
                                DEFAULT_FINANCE_CATEGORY_COLORS[trx.category] ||
                                '#475569',
                            }}
                          />
                          <span>{CATEGORY_LABELS[trx.category] || trx.category}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 font-bold tabular-nums">
                        <span
                          className={
                            isExpense
                              ? 'text-red-600 font-bold'
                              : 'text-emerald-700 font-bold'
                          }
                        >
                          {isExpense ? '- ' : '+ '}
                          {formatCurrency(trx.amount)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-stone-600 font-mono text-[11px]">
                        {trx.bankCardTitle ? (
                          <span className="flex items-center gap-1 font-sans">
                            <CreditCard className="w-3 h-3 text-stone-400" />
                            {toPersianDigits(trx.bankCardTitle)}
                          </span>
                        ) : (
                          'نقدی / سایر'
                        )}
                      </td>
                      <td className="py-3 px-4 text-stone-700">
                        {trx.paidByMemberName || 'صندوق مشترک'}
                      </td>
                      <td className="py-3 px-4 text-stone-500 tabular-nums">
                        {toPersianDigits(trx.date)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {isAdminOrOwner ? (
                          <div className="flex items-center justify-center gap-1">
                            {onUpdateTransaction && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditTransaction(trx)}
                                className="p-1 text-stone-400 hover:text-amber-800 rounded-md transition-colors cursor-pointer"
                                title="اصلاح هزینه / تراکنش"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setTrxToDelete(trx)}
                              className="p-1 text-stone-400 hover:text-rose-600 rounded-md transition-colors cursor-pointer"
                              title="حذف تراکنش"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-stone-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Transaction Modal */}
      {isAddModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsAddModalOpen(false);
            setEditingTransaction(null);
            setPendingOverdraft(null);
          }}
          title={editingTransaction ? 'اصلاح و ویرایش هزینه یا واریز' : 'ثبت هزینه یا واریز جدید'}
          description={
            editingTransaction
              ? 'مبلغ، عنوان، تاریخ یا کارت بانکی تراکنش را اصلاح کنید'
              : 'ثبت دقیق هزینه و تعیین کارت بانکی مبدأ یا مقصد برای شفافیت حساب‌های خانه'
          }
          maxWidth="md"
        >
          <form onSubmit={handleSaveTransaction} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  نوع تراکنش
                </label>
                <select
                  value={formData.type}
                  onChange={(e) => {
                    const nextType = e.target.value as TransactionType;
                    setPendingOverdraft(null);
                    setFormData((prev) => ({
                      ...prev,
                      type: nextType,
                      category:
                        nextType === 'income'
                          ? 'petty_cash_deposit'
                          : prev.category === 'petty_cash_deposit'
                            ? 'groceries'
                            : prev.category || 'groceries',
                    }));
                  }}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
                >
                  <option value="expense">هزینه و برداشت</option>
                  <option value="income">واریز به تنخواه</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  دسته‌بندی
                </label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
                >
                  {(formData.type === 'income' ? INCOME_CATEGORY_KEYS : EXPENSE_CATEGORY_KEYS).map(
                    (key) => (
                      <option key={key} value={key}>
                        {CATEGORY_LABELS[key]}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                عنوان هزینه یا بابت <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder={focusedField === 'trxTitle' ? '' : 'مثال: خرید تره‌بار یا شارژ ساختمان'}
                value={formData.title || ''}
                onFocus={() => setFocusedField('trxTitle')}
                onBlur={() => setFocusedField(null)}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <CurrencyInput
                  label="مبلغ تراکنش"
                  required
                  placeholder="مثال: ۱,۲۰۰,۰۰۰"
                  value={formData.amount || 0}
                  onChange={(val) => setFormData({ ...formData, amount: val })}
                />
              </div>

              <div>
                <PersianDatePicker
                  label="تاریخ پرداخت"
                  value={formData.date || getTodayPersian().str}
                  onChange={(val) => setFormData({ ...formData, date: val })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  کارت بانکی مبدأ / مقصد
                </label>
                <select
                  value={formData.bankCardId || ''}
                  onChange={(e) => setFormData({ ...formData, bankCardId: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
                >
                  <option value="">بدون کارت (نقدی / سایر)</option>
                  {bankCards.map((card) => (
                    <option key={card.id} value={card.id}>
                      {card.bankName} - {toPersianDigits(card.cardNumber)} ({card.ownerName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  پرداخت شده توسط
                </label>
                <select
                  value={formData.paidByMemberId || ''}
                  onChange={(e) => setFormData({ ...formData, paidByMemberId: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
                >
                  {familyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.relation})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                توضیحات و شماره پیگیری
              </label>
              <textarea
                rows={2}
                value={formData.notes || ''}
                onFocus={() => setFocusedField('trxNotes')}
                onBlur={() => setFocusedField(null)}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder={focusedField === 'trxNotes' ? '' : 'یادداشت، نام فروشگاه یا کد پیگیری...'}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
              />
            </div>

            {pendingOverdraft && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 space-y-2.5 text-xs">
                <div className="flex items-start gap-2 text-rose-900 font-bold">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>هشدار: مبلغ هزینه از مانده تنخواه بیشتر است!</span>
                </div>
                <p className="text-rose-800 leading-relaxed">
                  مانده قابل برداشت فعلی تنخواه{' '}
                  <strong className="tabular-nums">{formatCurrency(pendingOverdraft.currentBalance)}</strong>{' '}
                  است، اما مبلغ واردشده{' '}
                  <strong className="tabular-nums">{formatCurrency(pendingOverdraft.payload.amount)}</strong>{' '}
                  می‌باشد (کسری:{' '}
                  <strong className="tabular-nums">{formatCurrency(pendingOverdraft.deficit)}</strong>).
                  آیا با ثبت این تراکنش با وجود کسری تنخواه موافق هستید؟
                </p>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPendingOverdraft(null)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] text-[var(--hy-text)] font-medium cursor-pointer"
                  >
                    بازگشت و اصلاح مبلغ
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commitTransaction(
                        pendingOverdraft.payload,
                        pendingOverdraft.editingTarget
                      )
                    }
                    className="hy-btn-danger px-3.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                  >
                    بله، با کسری ثبت شود
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingTransaction(null);
                  setPendingOverdraft(null);
                }}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-lg cursor-pointer"
              >
                {editingTransaction ? 'ذخیره تغییرات هزینه' : 'ثبت تراکنش'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Bank Cards Manager Modal */}
      {isBankCardManagerOpen && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsBankCardManagerOpen(false);
            setEditingCard(null);
            setShowAddBankInput(false);
          }}
          title="مدیریت کارت‌ها و حساب‌های بانکی خانه"
          description="انتخاب بانک از فهرست، تعیین صاحب حساب از اعضای خانواده یا شخص دیگر"
          maxWidth="md"
        >
          <div className="space-y-4">
            {isAdminOrOwner ? (
            <form onSubmit={handleSaveCard} className="space-y-3 p-3.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
              <div className="font-bold text-[var(--hy-text)] text-xs">
                {editingCard ? 'ویرایش کارت بانکی' : 'افزودن کارت بانکی جدید'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] text-[var(--hy-text-muted)] font-medium">نام بانک</label>
                    {isAdminOrOwner && (
                      <button
                        type="button"
                        onClick={() => setShowAddBankInput(!showAddBankInput)}
                        className="text-[10px] font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer"
                      >
                        {showAddBankInput ? 'بستن' : '+ افزودن بانک جدید'}
                      </button>
                    )}
                  </div>

                  {showAddBankInput && isAdminOrOwner ? (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="نام بانک جدید..."
                        value={newBankNameInput}
                        onChange={(e) => setNewBankNameInput(e.target.value)}
                        className="hy-input grow px-2.5 py-1.5 text-xs rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={handleAddNewBank}
                        className="hy-btn-primary px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer shrink-0"
                      >
                        ثبت
                      </button>
                    </div>
                  ) : (
                    <select
                      value={cardForm.bankName}
                      onChange={(e) => setCardForm({ ...cardForm, bankName: e.target.value })}
                      className="hy-input w-full px-3 py-1.5 text-xs rounded-lg cursor-pointer"
                    >
                      {bankNames.map((bn) => (
                        <option key={bn} value={bn}>
                          {bn}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--hy-text-muted)] font-medium mb-1">
                    شماره کارت ۱۶ رقمی
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    maxLength={19}
                    inputMode="numeric"
                    placeholder={focusedField === 'cardNumber' ? '' : '6037-9975-XXXX-5055'}
                    value={cardForm.cardNumber}
                    onFocus={() => setFocusedField('cardNumber')}
                    onBlur={() => setFocusedField(null)}
                    onChange={(e) =>
                      setCardForm({
                        ...cardForm,
                        cardNumber: formatCardNumberInput(e.target.value),
                      })
                    }
                    className="hy-input w-full px-3 py-1.5 text-xs rounded-lg font-mono text-left placeholder:font-sans"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--hy-text-muted)] font-medium mb-1">صاحب کارت / حساب</label>
                <select
                  value={cardForm.ownerSelection}
                  onChange={(e) => setCardForm({ ...cardForm, ownerSelection: e.target.value })}
                  className="hy-input w-full px-3 py-1.5 text-xs rounded-lg cursor-pointer"
                >
                  {familyMembers.map((member) => (
                    <option key={member.id} value={member.name}>
                      {member.name} ({member.relation})
                    </option>
                  ))}
                  <option value="__other__">سایر (شخص دیگر / حساب بیرونی)</option>
                </select>
              </div>

              {cardForm.ownerSelection === '__other__' && (
                <div>
                  <label className="block text-[11px] text-[var(--hy-text-muted)] font-medium mb-1">
                    نام شخص دیگر و توضیحات حساب <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثلاً: مدیر ساختمان آقای فرهمند، یا حساب مشترک..."
                    value={cardForm.customOwnerNote}
                    onChange={(e) => setCardForm({ ...cardForm, customOwnerNote: e.target.value })}
                    className="hy-input w-full px-3 py-1.5 text-xs rounded-lg"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                {editingCard && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCard(null);
                      setCardForm({
                        bankName: bankNames[0] || 'بانک ملی ایران',
                        cardNumber: '',
                        ownerSelection: familyMembers[0]?.name || '__other__',
                        customOwnerNote: '',
                      });
                    }}
                    className="px-3 py-1.5 text-xs text-[var(--hy-text-muted)] bg-[var(--hy-surface)] rounded-lg cursor-pointer"
                  >
                    انصراف
                  </button>
                )}
                <button
                  type="submit"
                  className="hy-btn-primary px-4 py-1.5 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {editingCard ? 'ذخیره تغییرات کارت' : 'ثبت کارت جدید'}
                </button>
              </div>
            </form>
            ) : (
              <div className="p-3 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-xs text-[var(--hy-text-muted)]">
                افزودن، ویرایش یا حذف کارت‌های بانکی و بانک‌ها فقط توسط مدیر یا مالک خانه امکان‌پذیر است.
              </div>
            )}

            {/* Admin Bank Names Quick Delete if custom */}
            {isAdminOrOwner && bankNames.length > 15 && (
              <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-[11px] space-y-1.5">
                <span className="font-semibold text-[var(--hy-text-muted)] block">بانک‌های افزوده‌شده توسط مدیر:</span>
                <div className="flex flex-wrap gap-1.5">
                  {bankNames.slice(15).map((customBank) => (
                    <span
                      key={customBank}
                      className="inline-flex items-center gap-1 px-2 py-0.5 bg-[var(--hy-surface)] border border-[var(--hy-border)] rounded-md text-[var(--hy-text)]"
                    >
                      <span>{customBank}</span>
                      <button
                        type="button"
                        onClick={() => {
                          deleteBankName(customBank);
                          setBankNames(getBankNames());
                        }}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        title="حذف نام بانک"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* List of existing cards */}
            <div className="space-y-2 max-h-60 overflow-y-auto">
              <div className="text-xs font-bold text-[var(--hy-text)]">کارت‌های ثبت شده ({toPersianDigits(bankCards.length)})</div>
              {bankCards.map((card) => (
                <div
                  key={card.id}
                  className="p-3 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface)] shadow-2xs flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="hy-btn-primary w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-[var(--hy-text)] text-xs">{card.bankName}</div>
                      <div className="text-[11px] font-mono text-[var(--hy-text-muted)] tabular-nums" dir="ltr">
                        {toPersianDigits(card.cardNumber)}
                      </div>
                      <div className="text-[10px] text-[var(--hy-text-subtle)]">
                        صاحب حساب: {card.ownerName}
                        {card.ownerType === 'other' && ' (سایر)'}
                      </div>
                    </div>
                  </div>

                  {isAdminOrOwner && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCard(card);
                          const isMember = familyMembers.some((m) => m.name === card.ownerName);
                          setCardForm({
                            bankName: card.bankName,
                            cardNumber: card.cardNumber,
                            ownerSelection: isMember && card.ownerType !== 'other' ? card.ownerName : '__other__',
                            customOwnerNote: isMember && card.ownerType !== 'other' ? '' : (card.ownerNote || card.ownerName),
                          });
                        }}
                        className="p-1.5 text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] rounded-md cursor-pointer"
                        title="ویرایش کارت"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {bankCards.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCard(card.id)}
                          className="p-1.5 text-rose-500 hover:text-rose-700 rounded-md cursor-pointer"
                          title="حذف کارت"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setIsBankCardManagerOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text)] bg-[var(--hy-surface-muted)] rounded-lg cursor-pointer"
              >
                بستن
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Set Monthly Budget Modal with CurrencyInput */}
      {isBudgetModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsBudgetModalOpen(false)}
          title="تنظیم سقف بودجه ماهانه خانه"
          description="مشخص کردن حداکثر سقف مجاز مخارج کل خانه برای ماه جاری"
          maxWidth="sm"
        >
          <form onSubmit={handleSaveBudget} className="space-y-4">
            <div>
              <CurrencyInput
                label="سقف کل بودجه ماهانه"
                placeholder="مثال: ۳۵,۰۰۰,۰۰۰"
                value={budgetLimitInput}
                onChange={(val) => {
                  setBudgetLimitInput(val);
                  setBudgetError(null);
                }}
              />
              {budgetError && (
                <p className="text-[11px] text-rose-600 mt-1.5 font-medium">{budgetError}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setIsBudgetModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer"
              >
                ذخیره سقف بودجه
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Recurring Monthly Expenses Modal */}
      {isRecurringModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsRecurringModalOpen(false)}
          title="هزینه‌های ثابت و تکرارشونده ماهانه"
          description="هزینه‌های تکراری هر ماه (مثل اجاره، حق اشتراک، سرویس یا نظافت ماهانه) را ثبت کنید تا سر موعد در دفتر مالی درج شوند."
          maxWidth="md"
        >
          <div className="space-y-4">
            <form
              onSubmit={handleSaveRecurringExpense}
              className="p-3.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-3"
            >
              <div className="text-xs font-bold text-[var(--hy-text)]">ثبت هزینه ماهانه جدید</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--hy-text-muted)] mb-1">
                    عنوان هزینه *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثلاً: اجاره خانه، سرویس‌کار ماهانه..."
                    value={recForm.title}
                    onChange={(e) => setRecForm({ ...recForm, title: e.target.value })}
                    className="hy-input w-full px-3 py-1.5 text-xs rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--hy-text-muted)] mb-1">
                    دسته‌بندی
                  </label>
                  <select
                    value={recForm.category}
                    onChange={(e) =>
                      setRecForm({ ...recForm, category: e.target.value as ExpenseCategory })
                    }
                    className="hy-input w-full px-3 py-1.5 text-xs rounded-lg cursor-pointer"
                  >
                    {EXPENSE_CATEGORY_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {CATEGORY_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <CurrencyInput
                    label="مبلغ ماهانه (تومان)"
                    value={recForm.amount}
                    onChange={(val) => setRecForm({ ...recForm, amount: val })}
                    placeholder="۱,۵۰۰,۰۰۰"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--hy-text-muted)] mb-1">
                    روز ثبت در ماه (۱ تا ۲۹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={29}
                    value={recForm.dayOfMonth}
                    onChange={(e) =>
                      setRecForm({
                        ...recForm,
                        dayOfMonth: Math.min(29, Math.max(1, Number(e.target.value) || 1)),
                      })
                    }
                    className="hy-input w-full px-3 py-1.5 text-xs rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <input
                type="text"
                placeholder="توضیحات اختیاری..."
                value={recForm.notes}
                onChange={(e) => setRecForm({ ...recForm, notes: e.target.value })}
                className="hy-input w-full px-3 py-1.5 text-xs rounded-lg"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--hy-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recForm.autoGenerate}
                    onChange={(e) => setRecForm({ ...recForm, autoGenerate: e.target.checked })}
                    className="rounded"
                  />
                  <span>ثبت خودکار ماهانه در دفتر مالی</span>
                </label>

                <button
                  type="submit"
                  className="hy-btn-primary px-4 py-1.5 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  + ذخیره هزینه ثابت
                </button>
              </div>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--hy-text)]">
                  لیست هزینه‌های تکرارشونده ({toPersianDigits(expenseTemplates.length)})
                </span>
                {onGenerateRecurringNow && expenseTemplates.some((t) => t.isActive) && (
                  <button
                    type="button"
                    onClick={onGenerateRecurringNow}
                    className="hy-btn-soft px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    اعمال برای این ماه
                  </button>
                )}
              </div>

              {expenseTemplates.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--hy-text-subtle)] border border-dashed border-[var(--hy-border)] rounded-xl">
                  هنوز هزینه ثابت ماهانه‌ای ثبت نشده است.
                </div>
              ) : (
                expenseTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="p-3 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--hy-text)] truncate">{tpl.title}</div>
                      <div className="text-[11px] text-[var(--hy-text-muted)] tabular-nums mt-0.5">
                        {formatCurrency(tpl.amount)} · هر ماه روز {toPersianDigits(tpl.dayOfMonth)}
                        {tpl.lastGeneratedMonth ? ` · آخرین ثبت: ${toPersianDigits(tpl.lastGeneratedMonth)}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onToggleRecurringTemplate && (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleRecurringTemplate({ ...tpl, isActive: !tpl.isActive })
                          }
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer flex items-center gap-1 ${
                            tpl.isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] border border-[var(--hy-border)]'
                          }`}
                        >
                          <Power className="w-3 h-3" />
                          <span>{tpl.isActive ? 'فعال' : 'متوقف'}</span>
                        </button>
                      )}
                      {onDeleteRecurringTemplate && (
                        <button
                          type="button"
                          onClick={() => onDeleteRecurringTemplate(tpl.id)}
                          className="p-1 text-[var(--hy-text-subtle)] hover:text-rose-600 rounded cursor-pointer"
                          title="حذف الگو"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setIsRecurringModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] rounded-lg cursor-pointer"
              >
                بستن
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Transaction Confirmation */}
      {trxToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setTrxToDelete(null)}
          onConfirm={() => {
            onDeleteTransaction(trxToDelete.id);
            setTrxToDelete(null);
          }}
          title="حذف تراکنش"
          message={`آیا از حذف تراکنش «${trxToDelete.title}» به مبلغ ${formatCurrency(trxToDelete.amount)} اطمینان دارید؟`}
        />
      )}
    </div>
  );
};
