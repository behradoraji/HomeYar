import {
  AppLanguage,
  Asset,
  FinancialTransaction,
  Home,
  InventoryItem,
  MonthlyBudget,
  ShoppingItem,
  TaskItem,
  UtilityService,
} from '../types';
import { getTodayPersian } from './persianDate';

export interface HomeReportDataset {
  home: Home;
  language: AppLanguage;
  transactions: FinancialTransaction[];
  budget?: MonthlyBudget;
  utilities: UtilityService[];
  shoppingItems: ShoppingItem[];
  inventoryItems: InventoryItem[];
  tasks: TaskItem[];
  assets: Asset[];
}

const TX_CATEGORY_LABELS_FA: Record<string, string> = {
  utilities: 'قبوض و انشعابات',
  building_charge: 'شارژ ساختمان',
  maintenance: 'تعمیرات و نگهداری',
  groceries: 'خواربار و سوپرمارکت',
  household_goods: 'لوازم مصرفی خانه',
  internet_comms: 'اینترنت و ارتباطات',
  taxes_insurance: 'بیمه و عوارض',
  petty_cash_deposit: 'واریز به تنخواه',
  other: 'سایر مخارج',
};

const PAYMENT_METHOD_LABELS_FA: Record<string, string> = {
  card: 'کارت بانکی',
  transfer: 'انتقال وجه',
  cash: 'نقدی',
  auto: 'پرداخت خودکار',
};

const sanitizeFilename = (str: string): string =>
  String(str || 'homeyar')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '_');

export const exportHomeExcelReport = async (data: HomeReportDataset): Promise<void> => {
  const XLSX = await import('xlsx');
  const { home, language, transactions, budget, utilities, shoppingItems, inventoryItems, tasks, assets } = data;
  const isEn = language === 'en';
  const today = getTodayPersian().str;

  const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const netBalance = totalIncome - totalExpense;
  const budgetCap = budget?.totalAllocated || 0;

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: !isEn }] };

  // Sheet 1: Summary
  const summaryRows = [
    [isEn ? 'HomeYar Report' : 'گزارش جامع خانه‌یار', home.name],
    [isEn ? 'Generated At' : 'تاریخ گزارش', isEn ? new Date().toLocaleDateString('en-US') : today],
    [isEn ? 'City / Address' : 'شهر و نشانی', `${home.city || ''} ${home.address || ''}`.trim()],
    ['', ''],
    [isEn ? 'Total Income (Toman)' : 'جمع کل واریزی / تنخواه (تومان)', totalIncome],
    [isEn ? 'Total Expenses (Toman)' : 'جمع کل مخارج (تومان)', totalExpense],
    [isEn ? 'Remaining Balance (Toman)' : 'مانده تنخواه (تومان)', netBalance],
    [isEn ? 'Monthly Budget Cap (Toman)' : 'سقف بودجه ماهانه (تومان)', budgetCap],
    [isEn ? 'Assets Count' : 'تعداد لوازم و دارایی‌ها', assets.length],
    [isEn ? 'Open Tasks Count' : 'وظایف در حال انجام', tasks.filter((t) => !t.isCompleted).length],
    [isEn ? 'Pending Shopping Count' : 'اقلام در انتظار خرید', shoppingItems.filter((s) => !s.isPurchased).length],
    [isEn ? 'Low Stock Pantry Items' : 'اقلام کمبود انبارک', inventoryItems.filter((i) => i.isLowStock).length],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 34 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, isEn ? 'Summary' : 'خلاصه وضعیت');

  // Sheet 2: Transactions
  const txRows = transactions.map((t) => ({
    [isEn ? 'Title' : 'شرح تراکنش']: t.title,
    [isEn ? 'Type' : 'نوع']: t.type === 'income' ? (isEn ? 'Income' : 'واریز / درآمد') : (isEn ? 'Expense' : 'هزینه / برداشت'),
    [isEn ? 'Category' : 'دسته‌بندی']: isEn ? t.category : (TX_CATEGORY_LABELS_FA[t.category] || t.category),
    [isEn ? 'Amount (Toman)' : 'مبلغ (تومان)']: t.amount,
    [isEn ? 'Date' : 'تاریخ']: t.date,
    [isEn ? 'Method' : 'روش پرداخت']: isEn ? t.paymentMethod : (PAYMENT_METHOD_LABELS_FA[t.paymentMethod] || t.paymentMethod),
    [isEn ? 'Paid By' : 'توسط']: t.paidByMemberName || '-',
    [isEn ? 'Notes' : 'یادداشت']: t.notes || '',
  }));
  const wsTx = XLSX.utils.json_to_sheet(
    txRows.length > 0
      ? txRows
      : [{ [isEn ? 'Message' : 'پیام']: isEn ? 'No transactions recorded.' : 'تراکنشی ثبت نشده است.' }]
  );
  wsTx['!cols'] = [{ wch: 28 }, { wch: 16 }, { wch: 22 }, { wch: 18 }, { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsTx, isEn ? 'Transactions' : 'تراکنش‌های مالی');

  // Sheet 3: Utilities & Bills
  const billRows = utilities.map((u) => ({
    [isEn ? 'Title' : 'عنوان قبض']: u.title,
    [isEn ? 'Provider' : 'شرکت / سازمان']: u.provider,
    [isEn ? 'Period' : 'دوره']: u.period,
    [isEn ? 'Amount (Toman)' : 'مبلغ (تومان)']: u.billAmount,
    [isEn ? 'Due Date' : 'مهلت پرداخت']: u.dueDate,
    [isEn ? 'Status' : 'وضعیت']: u.paymentStatus === 'paid' ? (isEn ? 'Paid' : 'پرداخت‌شده') : (isEn ? 'Unpaid' : 'در انتظار پرداخت'),
    [isEn ? 'Billing ID' : 'شناسه قبض']: u.billingId,
  }));
  const wsBills = XLSX.utils.json_to_sheet(
    billRows.length > 0
      ? billRows
      : [{ [isEn ? 'Message' : 'پیام']: isEn ? 'No utility bills recorded.' : 'قبضی ثبت نشده است.' }]
  );
  XLSX.utils.book_append_sheet(wb, wsBills, isEn ? 'Bills' : 'قبوض و خدمات');

  // Sheet 4: Shopping & Inventory
  const shopRows = shoppingItems.map((s) => ({
    [isEn ? 'Item' : 'نام کالا']: s.title,
    [isEn ? 'List Group' : 'عنوان لیست']: s.listGroup || '-',
    [isEn ? 'Quantity' : 'مقدار']: s.quantity,
    [isEn ? 'Unit' : 'واحد']: s.unit,
    [isEn ? 'Assigned To' : 'خریدار']: s.assignedMemberName || '-',
    [isEn ? 'Status' : 'وضعیت']: s.isPurchased ? (isEn ? 'Purchased' : 'خریداری‌شده') : (isEn ? 'Pending' : 'در انتظار خرید'),
    [isEn ? 'Price (Toman)' : 'قیمت (تومان)']: s.actualPrice || s.estimatedPrice || 0,
  }));
  const wsShop = XLSX.utils.json_to_sheet(
    shopRows.length > 0
      ? shopRows
      : [{ [isEn ? 'Message' : 'پیام']: isEn ? 'No shopping items.' : 'لیست خرید خالی است.' }]
  );
  XLSX.utils.book_append_sheet(wb, wsShop, isEn ? 'Shopping' : 'لیست خرید');

  const invRows = inventoryItems.map((inv) => ({
    [isEn ? 'Item' : 'نام کالا']: inv.title,
    [isEn ? 'Quantity' : 'موجودی']: inv.quantity,
    [isEn ? 'Min Threshold' : 'حد هشدار']: inv.minThreshold,
    [isEn ? 'Unit' : 'واحد']: inv.unit,
    [isEn ? 'Location' : 'قفسه / محل']: inv.location,
    [isEn ? 'Stock Status' : 'وضعیت']: inv.isLowStock ? (isEn ? 'Low Stock' : 'نیاز به شارژ') : (isEn ? 'OK' : 'کافی'),
  }));
  const wsInv = XLSX.utils.json_to_sheet(
    invRows.length > 0
      ? invRows
      : [{ [isEn ? 'Message' : 'پیام']: isEn ? 'No inventory items.' : 'انبارک خالی است.' }]
  );
  XLSX.utils.book_append_sheet(wb, wsInv, isEn ? 'Inventory' : 'موجودی انبارک');

  // Sheet 5: Tasks
  const taskRows = tasks.map((tk) => ({
    [isEn ? 'Task' : 'عنوان وظیفه']: tk.title,
    [isEn ? 'Category' : 'دسته‌بندی']: tk.category || '-',
    [isEn ? 'Assignee' : 'مسئول']: tk.assignedToMemberName,
    [isEn ? 'Due Date' : 'سررسید']: tk.dueDate,
    [isEn ? 'Status' : 'وضعیت']: tk.isCompleted ? (isEn ? 'Completed' : 'انجام‌شده') : (isEn ? 'Active' : 'در حال انجام'),
  }));
  const wsTasks = XLSX.utils.json_to_sheet(
    taskRows.length > 0
      ? taskRows
      : [{ [isEn ? 'Message' : 'پیام']: isEn ? 'No tasks.' : 'وظیفه‌ای ثبت نشده است.' }]
  );
  XLSX.utils.book_append_sheet(wb, wsTasks, isEn ? 'Tasks' : 'وظایف خانه');

  const fileName = `HomeYar_${sanitizeFilename(home.name)}_${today.replace(/\//g, '-')}.xlsx`;
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};
