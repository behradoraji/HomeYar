export type UserRole = 'owner' | 'admin' | 'member' | 'guest';

export interface Home {
  id: string;
  name: string;
  type: 'apartment' | 'villa' | 'townhouse' | 'other';
  address: string;
  city: string;
  areaSqm: number;
  postalCode?: string;
  ownerId: string;
  ownerName: string;
  userRole: UserRole;
  image: string;
  notes?: string;
  createdAt: string;
}

export interface FamilyMember {
  id: string;
  homeId: string;
  userId?: string;
  uid?: string;
  username?: string;
  name: string;
  relation: string; // e.g. همسر، فرزند، مادر، پدر، هم‌خانه
  role: UserRole;
  email: string;
  phone: string;
  avatar?: string;
  joinedDate: string;
  isCurrentUser?: boolean;
}

export type AssetCategory =
  | 'kitchen' // آشپزخانه
  | 'audio_video' // صوتی و تصویری
  | 'hvac' // سرمایش و گرمایش
  | 'furniture' // مبلمان و دکوراسیون
  | 'cleaning' // نظافت و شستشو
  | 'office' // کار و اداری
  | 'facility' // تأسیسات و موتورخانه
  | 'general'; // عمومی

export type AssetStatus = 'active' | 'in_repair' | 'retired';

export interface Asset {
  id: string;
  homeId: string;
  name: string;
  category: AssetCategory;
  room: string; // آشپزخانه، پذیرایی، اتاق خواب، بالکن و...
  brand: string;
  model: string;
  serialNumber: string;
  purchaseDate: string;
  purchasePrice: number; // Toman
  warrantyExpiryDate: string;
  status: AssetStatus;
  image: string;
  notes?: string;
  invoiceDocumentId?: string;
  maintenanceCount?: number;
}

export type PriorityLevel = 'low' | 'normal' | 'medium' | 'high' | 'urgent';

export type MaintenanceStatus =
  | 'reported' // گزارش شده
  | 'scheduled' // نوبت‌دهی شده
  | 'in_progress' // در حال انجام
  | 'completed' // تکمیل شده
  | 'cancelled'; // لغو شده

export interface MaintenanceIssue {
  id: string;
  homeId: string;
  assetId?: string;
  assetName?: string;
  title: string;
  description: string;
  priority: PriorityLevel;
  status: MaintenanceStatus;
  reportedDate: string;
  scheduledDate?: string;
  completedDate?: string;
  technicianName?: string;
  technicianPhone?: string;
  cost?: number; // Toman
  warrantyMonths?: number;
  notes?: string;
  photos?: string[];
}

export interface PeriodicMaintenanceSchedule {
  id: string;
  homeId: string;
  assetId?: string;
  assetName: string;
  title: string;
  frequencyMonths: number;
  lastDoneDate: string;
  nextDueDate: string;
  instructions: string;
}

export type TransactionType = 'expense' | 'income';

export type ExpenseCategory =
  | 'utilities' // قبوض و انشعابات
  | 'building_charge' // شارژ و مدیریت ساختمان
  | 'maintenance' // تعمیرات و نگهداری
  | 'groceries' // مواد غذایی و سوپرمارکت
  | 'household_goods' // وسایل و ابزار خانه
  | 'internet_comms' // اینترنت و ارتباطات
  | 'taxes_insurance' // بیمه و مالیات
  | 'petty_cash_deposit' // واریز به تنخواه
  | 'other'; // سایر

export interface BankCard {
  id: string;
  homeId: string;
  bankName: string; // e.g. بانک ملی، بانک ملت، بانک سامان، بلو بانک...
  cardNumber: string; // e.g. "۶۰۳۷-۹۹۷۵-۳۳۲۱-۵۰۵۵"
  ownerName: string;
  ownerType?: 'member' | 'other';
  ownerNote?: string;
  color?: string;
}

export interface FinancialTransaction {
  id: string;
  homeId: string;
  type: TransactionType;
  category: ExpenseCategory;
  title: string;
  amount: number; // Toman
  date: string;
  paidByMemberId?: string;
  paidByMemberName?: string;
  paymentMethod: 'card' | 'transfer' | 'cash' | 'auto';
  bankCardId?: string;
  bankCardTitle?: string;
  receiptDocumentId?: string;
  notes?: string;
}

export interface MonthlyBudget {
  id: string;
  homeId: string;
  month: string; // e.g. "۱۴۰۳/۰۸"
  totalAllocated: number;
  spentAmount: number;
}

export type DocumentCategory =
  | 'invoice' // فاکتور خرید
  | 'warranty' // برگه گارانتی
  | 'rental_agreement' // قرارداد اجاره
  | 'deed' // سند مالکیت / بنچاق
  | 'insurance' // بیمه‌نامه
  | 'receipt' // رسید پرداخت
  | 'other'; // سایر

export interface DocumentItem {
  id: string;
  homeId: string;
  title: string;
  category: DocumentCategory;
  relatedAssetId?: string;
  relatedAssetName?: string;
  fileNumber?: string;
  uploadDate: string;
  expiryDate?: string;
  fileSize: string;
  fileUrl?: string;
  notes?: string;
}

export type ShoppingCategory =
  | 'supermarket' // سوپرمارکت
  | 'produce' // میوه و تره‌بار
  | 'cleaning_supplies' // شوینده و بهداشتی
  | 'tools_repairs' // ابزار و تأسیسات
  | 'home_decor' // دکوراسیون و خانه
  | 'other'; // متفرقه

export interface ShoppingItem {
  id: string;
  homeId: string;
  title: string;
  category: ShoppingCategory;
  quantity: number;
  unit: string;
  estimatedPrice: number; // Toman
  actualPrice?: number;
  listGroup?: string; // نام لیست خرید گروهی (مثلاً: خرید هفتگی)
  createdAt?: string;
  isPurchased: boolean;
  purchasedAt?: string;
  priority: PriorityLevel;
  assignedMemberId?: string;
  assignedMemberName?: string;
}

export interface Warehouse {
  id: string;
  homeId: string;
  name: string;
  description?: string;
  isDefault?: boolean;
}

export interface InventoryItem {
  id: string;
  homeId: string;
  warehouseId?: string;
  title: string;
  category: string;
  quantity: number;
  minThreshold: number;
  unit: string;
  location: string; // e.g. کابینت آشپزخانه، کمد بهداشتی
  isLowStock: boolean;
  buyerMemberId?: string;
  buyerMemberName?: string;
}

export type UtilityServiceType =
  | 'electricity' // برق
  | 'water' // آب
  | 'gas' // گاز
  | 'internet' // اینترنت
  | 'building_charge' // شارژ ساختمان
  | 'waste_cleaning' // پسماند و خدمات
  | string;

export interface CustomServiceType {
  id: string;
  homeId: string;
  label: string;
  iconName: string;
  colorClass: string;
}

export interface AppNotification {
  id: string;
  homeId: string;
  title: string;
  message: string;
  senderName?: string;
  targetMemberId?: string;
  targetMemberName?: string;
  targetModule?: NavigationModule;
  targetItemId?: string;
  timestamp: string;
  isRead?: boolean;
  type:
    | 'task_completed'
    | 'task_assigned'
    | 'shopping_list'
    | 'bill_due'
    | 'due_alert'
    | 'warranty_alert'
    | 'maintenance'
    | 'system';
}

export interface UtilityService {
  id: string;
  homeId: string;
  serviceType: UtilityServiceType;
  title: string;
  billingId: string; // شناسه قبض
  paymentId: string; // شناسه پرداخت
  provider: string; // شرکت یا سازمان ارائه دهنده
  period: string; // دوره مثلا "مهر و آبان ۱۴۰۳"
  billAmount: number; // Toman
  dueDate: string;
  paymentStatus: 'paid' | 'unpaid' | 'overdue';
  paidAt?: string;
  receiptNumber?: string;
  receiptImage?: string;
  autoPayEnabled?: boolean;
}

export interface TaskItem {
  id: string;
  homeId: string;
  title: string;
  assignedToMemberId: string;
  assignedToMemberName: string;
  priority: PriorityLevel;
  dueDate: string;
  isCompleted: boolean;
  completedAt?: string;
  category?: string;
}

export interface ReminderItem {
  id: string;
  homeId: string;
  type:
    | 'bill'
    | 'maintenance'
    | 'warranty'
    | 'document'
    | 'shopping'
    | 'task'
    | 'installment'
    | 'vehicle';
  title: string;
  description: string;
  dueDate: string;
  isDismissed: boolean;
  urgency: 'normal' | 'urgent';
  targetModule: NavigationModule;
}

export interface CalendarNote {
  id: string;
  homeId: string;
  date: string;
  eventId?: string;
  eventTitle?: string;
  note: string;
  authorName: string;
  createdAt: string;
}

export type InstallmentCategory =
  | 'bank_loan'
  | 'credit_purchase'
  | 'housing_rent'
  | 'vehicle_loan'
  | 'family_debt'
  | 'other';

export type InstallmentStatus = 'active' | 'completed' | 'paused';

export interface InstallmentPlan {
  id: string;
  homeId: string;
  title: string;
  category: InstallmentCategory;
  lenderName?: string;
  totalAmount: number;
  installmentAmount: number;
  totalInstallments: number;
  paidInstallments: number;
  startDate: string;
  nextDueDate: string;
  lastPaidDate?: string;
  autoRecordExpense: boolean;
  status: InstallmentStatus;
  notes?: string;
}

export type VehicleType =
  | 'sedan'
  | 'suv'
  | 'pickup'
  | 'van'
  | 'motorcycle'
  | 'hybrid_ev'
  | 'other';

export type FuelType =
  | 'petrol'
  | 'cng_petrol'
  | 'diesel'
  | 'hybrid'
  | 'electric';

export type VehicleLogMainGroup =
  | 'periodic_service'
  | 'repair_parts'
  | 'insurance_legal'
  | 'fuel_tolls';

export type VehicleLogCategory =
  | 'engine_oil'
  | 'gearbox_oil'
  | 'timing_belt'
  | 'brake_pads'
  | 'tires_alignment'
  | 'battery_electrical'
  | 'suspension_steering'
  | 'cooling_ac'
  | 'spark_injector'
  | 'body_paint_wash'
  | 'third_party_insurance'
  | 'body_insurance'
  | 'technical_inspection'
  | 'vehicle_tax_tolls'
  | 'fines_violations'
  | 'fuel'
  | 'parking_care'
  | 'other';

export interface Vehicle {
  id: string;
  homeId: string;
  name: string;
  vehicleType: VehicleType;
  brand: string;
  model: string;
  year?: string;
  plateNumber: string;
  color?: string;
  fuelType: FuelType;
  currentMileageKm: number;
  nextOilChangeKm?: number;
  nextServiceDate?: string;
  thirdPartyInsuranceExpiry?: string;
  bodyInsuranceExpiry?: string;
  technicalInspectionExpiry?: string;
  fuelCardNumber?: string;
  driverMemberName?: string;
  notes?: string;
}

export interface VehicleServiceLog {
  id: string;
  homeId: string;
  vehicleId: string;
  vehicleName: string;
  mainGroup: VehicleLogMainGroup;
  category: VehicleLogCategory;
  title: string;
  date: string;
  mileageKm?: number;
  nextDueMileageKm?: number;
  nextDueDate?: string;
  cost: number;
  serviceCenterName?: string;
  recordAsExpense?: boolean;
  notes?: string;
}

export type RecurringTemplateKind = 'bill' | 'expense';

export interface RecurringTemplate {
  id: string;
  homeId: string;
  title: string;
  kind: RecurringTemplateKind;
  category: string;
  amount: number;
  dayOfMonth: number;
  provider?: string;
  billingId?: string;
  paymentId?: string;
  notes?: string;
  autoGenerate: boolean;
  isActive: boolean;
  lastGeneratedMonth?: string;
  createdAt: string;
}

export interface AssistantAction {
  id?: string;
  label?: string;
  type:
    | 'create_task'
    | 'create_shopping'
    | 'create_reminder'
    | 'create_expense'
    | 'create_maintenance'
    | 'set_budget'
    | 'create_recurring'
    | 'create_calendar_note'
    | 'create_member';
  task?: {
    title: string;
    priority?: PriorityLevel;
    dueDate?: string;
    category?: string;
    assignedToName?: string;
  };
  shoppingItems?: Array<{
    title: string;
    quantity?: number;
    unit?: string;
    category?: ShoppingCategory;
  }>;
  reminder?: {
    title: string;
    type?: ReminderItem['type'];
    dueDate?: string;
    urgency?: 'normal' | 'urgent';
    description?: string;
  };
  expense?: {
    title: string;
    amount: number;
    category?: ExpenseCategory;
    date?: string;
    notes?: string;
  };
  maintenance?: {
    title: string;
    priority?: PriorityLevel;
    assetName?: string;
    description?: string;
  };
  budget?: {
    monthlyLimit: number;
    month?: string;
  };
  recurring?: {
    title: string;
    kind: RecurringTemplateKind;
    category: string;
    amount: number;
    dayOfMonth: number;
    provider?: string;
  };
  calendarNote?: {
    date?: string;
    dayOffset?: number;
    eventTitle: string;
    note: string;
  };
  member?: {
    name: string;
    relation?: string;
    role?: UserRole;
    phone?: string;
    email?: string;
    username?: string;
    password?: string;
  };
}

export interface AssistantPendingAction extends AssistantAction {
  id: string;
}

export interface AssistantChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  imageDataUrl?: string;
  audioDataUrl?: string;
  audioDurationSec?: number;
  source?: string;
  executedActionSummary?: string;
  pendingActions?: AssistantPendingAction[];
  pendingActionsConfirmed?: boolean;
  suggestedActions?: Array<{
    module: NavigationModule;
    label: string;
  }>;
  suggestedAction?: {
    type: 'navigate' | 'add_record' | 'view_item';
    module?: NavigationModule;
    label: string;
  };
}

export interface NavigationDeepLink {
  module: NavigationModule;
  itemId?: string;
  itemTitle?: string;
  itemKind?: string;
  dueDate?: string;
  token: number;
}

export type NavigationModule =
  | 'dashboard'
  | 'assets'
  | 'maintenance'
  | 'finance'
  | 'installments'
  | 'forecast'
  | 'vehicles'
  | 'documents'
  | 'family'
  | 'tasks'
  | 'shopping'
  | 'services'
  | 'reminders'
  | 'assistant'
  | 'settings';

export type AppLanguage = 'fa' | 'en';

export type PanelTheme =
  | 'midnight_luxury'
  | 'royal_cobalt'
  | 'forest_sage'
  | 'rose_velvet'
  | 'homey_sage'
  | 'mediterranean'
  | 'ocean_breeze'
  | 'lavender_dream'
  | 'sunset';

export type ThemeMode = 'light' | 'dark' | 'system';

export type ThemeRadiusScale = 'compact' | 'balanced' | 'rounded';

export interface CustomThemeOverrides {
  primaryColor?: string;
  secondaryColor?: string;
  canvasColor?: string;
  radiusScale?: ThemeRadiusScale;
}

export type NotificationSoundTone = 'chime' | 'bell' | 'soft' | 'none';

export interface NotificationSettings {
  soundEnabled: boolean;
  tone: NotificationSoundTone;
}

export interface SecuritySettings {
  idleLogoutMinutes: number; // 0 = disabled
  idleWarningSeconds: number; // default 30 seconds warning before logout
}

export type CategoryColorScope = 'finance' | 'tasks' | 'shopping' | 'assets';

export interface UserAccount {
  id: string;
  name: string;
  username: string; // English-only login username
  identifier: string; // normalized username or legacy phone/email
  phone?: string;
  email?: string;
  passwordHash: string;
  language: AppLanguage;
  createdAt: string;
}

export interface AuthSession {
  userId: string;
  name: string;
  username?: string;
  identifier: string;
  language: AppLanguage;
  loggedInAt: string;
  token?: string;
}

export interface InviteToken {
  code: string;
  homeId: string;
  homeName: string;
  role: UserRole;
  relation: string;
  invitedName?: string;
  createdByName: string;
  createdAt: string;
  redeemedCount: number;
}

export type AiEndpointCategory = 'chat' | 'scan' | 'tts';

export interface HomeAiQuotaConfig {
  dailyRequestLimit: number;
  monthlyRequestLimit: number;
  dailyTokenLimit: number;
  monthlyTokenLimit: number;
  chatDailyLimit: number;
  scanDailyLimit: number;
  ttsDailyLimit: number;
  updatedAt?: string;
  updatedByUserId?: string;
}

export interface AiCategoryUsageBucket {
  requests: number;
  geminiCalls: number;
  cachedHits: number;
  localFallbacks: number;
  inputTokens: number;
  outputTokens: number;
}

export interface AiUsageUserSummary {
  userId: string;
  name?: string;
  requests: number;
  inputTokens: number;
  outputTokens: number;
  lastUsedAt: string;
}

export interface AiUsagePeriodBucket {
  requests: number;
  geminiCalls: number;
  cachedHits: number;
  inputTokens: number;
  outputTokens: number;
  byCategory: Record<AiEndpointCategory, AiCategoryUsageBucket>;
  byUser: Record<string, Omit<AiUsageUserSummary, 'userId'>>;
}

export interface HomeAiUsageResponse {
  success: boolean;
  homeId: string;
  canEditQuota: boolean;
  dateKey: string;
  monthKey: string;
  quota: HomeAiQuotaConfig;
  daily: AiUsagePeriodBucket;
  monthly: AiUsagePeriodBucket;
  rateLimits: {
    chat: { userPerMinute: number; homePerMinute: number };
    scan: { userPerMinute: number; homePerMinute: number };
    tts: { userPerMinute: number; homePerMinute: number };
  };
}

