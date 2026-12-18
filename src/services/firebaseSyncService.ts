import { onAuthStateChanged, updateProfile, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signOutFirebase,
  testFirestoreConnection,
} from '../firebase';
import {
  AppLanguage,
  AppNotification,
  Asset,
  AuthSession,
  BankCard,
  CustomServiceType,
  DocumentItem,
  FamilyMember,
  FinancialTransaction,
  Home,
  InventoryItem,
  InviteToken,
  MaintenanceIssue,
  MonthlyBudget,
  PanelTheme,
  ThemeMode,
  PeriodicMaintenanceSchedule,
  ReminderItem,
  CalendarNote,
  ShoppingItem,
  TaskItem,
  UtilityService,
  Warehouse,
  InstallmentPlan,
  Vehicle,
  VehicleServiceLog,
  RecurringTemplate,
} from '../types';
import { normalizePanelTheme, normalizeThemeMode } from '../utils/theme';
import {
  ensureCleanHomeForUser,
  isUntouchedDefaultHome,
  mirrorStorageKeyFromCloud,
  readStoredRaw,
  registerCloudActionHooks,
  registerCloudWriteHook,
  scheduleServerSyncPush,
  setCloudAuthActiveFlag,
  STORAGE_KEYS,
} from './storageService';

export interface CloudSyncState {
  isFirebaseConfigured: boolean;
  firebaseUid: string | null;
  firebaseEmail: string | null;
  firebaseDisplayName: string | null;
  isConnected: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  syncedHomesCount: number;
  error: string | null;
}

const initialCloudState: CloudSyncState = {
  isFirebaseConfigured: true,
  firebaseUid: null,
  firebaseEmail: null,
  firebaseDisplayName: null,
  isConnected: false,
  isSyncing: false,
  lastSyncedAt: null,
  syncedHomesCount: 0,
  error: null,
};

let cloudState: CloudSyncState = { ...initialCloudState };
const cloudListeners = new Set<(state: CloudSyncState) => void>();

export const getCloudSyncState = (): CloudSyncState => cloudState;

export const subscribeToCloudSync = (cb: (state: CloudSyncState) => void): (() => void) => {
  cloudListeners.add(cb);
  cb(cloudState);
  return () => {
    cloudListeners.delete(cb);
  };
};

const emitCloudState = (patch: Partial<CloudSyncState>) => {
  cloudState = { ...cloudState, ...patch };
  cloudListeners.forEach((fn) => {
    try {
      fn(cloudState);
    } catch (e) {
      console.error('Cloud listener error:', e);
    }
  });
};

// -----------------------------------------------------------------------------
// Schema & Boundary Helpers (Strict Alignment with firebase-blueprint & rules)
// -----------------------------------------------------------------------------
const sanitizeId = (raw: string, fallbackPrefix = 'id'): string => {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
};

const clampStr = (val: unknown, maxLen: number, fallback = ''): string => {
  const s = typeof val === 'string' ? val : String(val ?? fallback);
  return s.length > maxLen ? s.slice(0, maxLen) : s;
};

const clampOptionalStr = (val: unknown, maxLen: number): string | undefined => {
  if (val === undefined || val === null || val === '') return undefined;
  const s = typeof val === 'string' ? val : String(val);
  return s.length > maxLen ? s.slice(0, maxLen) : s;
};

const clampImage = (val: unknown, maxLen = 480000): string | undefined => {
  if (typeof val !== 'string' || !val) return undefined;
  // Ignore oversized inline base64 payloads exceeding Firestore doc safety ceiling
  if (val.length > maxLen) return undefined;
  return val;
};

const stripUndefined = <T extends Record<string, any>>(obj: T): T => {
  const out: Record<string, any> = {};
  Object.keys(obj).forEach((k) => {
    if (obj[k] !== undefined) out[k] = obj[k];
  });
  return out as T;
};

type SubCollectionName =
  | 'members'
  | 'assets'
  | 'maintenance'
  | 'schedules'
  | 'transactions'
  | 'budgets'
  | 'bankCards'
  | 'documents'
  | 'shopping'
  | 'warehouses'
  | 'inventory'
  | 'utilities'
  | 'recurringTemplates'
  | 'serviceTypes'
  | 'tasks'
  | 'reminders'
  | 'calendarNotes'
  | 'installments'
  | 'vehicles'
  | 'vehicleLogs'
  | 'notifications';

const KEY_TO_SUBCOLLECTION: Record<string, SubCollectionName> = {
  [STORAGE_KEYS.MEMBERS]: 'members',
  [STORAGE_KEYS.ASSETS]: 'assets',
  [STORAGE_KEYS.MAINTENANCE]: 'maintenance',
  [STORAGE_KEYS.SCHEDULES]: 'schedules',
  [STORAGE_KEYS.TRANSACTIONS]: 'transactions',
  [STORAGE_KEYS.BUDGETS]: 'budgets',
  [STORAGE_KEYS.BANK_CARDS]: 'bankCards',
  [STORAGE_KEYS.DOCUMENTS]: 'documents',
  [STORAGE_KEYS.SHOPPING]: 'shopping',
  [STORAGE_KEYS.WAREHOUSES]: 'warehouses',
  [STORAGE_KEYS.INVENTORY]: 'inventory',
  [STORAGE_KEYS.UTILITIES]: 'utilities',
  [STORAGE_KEYS.RECURRING_TEMPLATES]: 'recurringTemplates',
  [STORAGE_KEYS.SERVICE_TYPES]: 'serviceTypes',
  [STORAGE_KEYS.TASKS]: 'tasks',
  [STORAGE_KEYS.REMINDERS]: 'reminders',
  [STORAGE_KEYS.CALENDAR_NOTES]: 'calendarNotes',
  [STORAGE_KEYS.INSTALLMENTS]: 'installments',
  [STORAGE_KEYS.VEHICLES]: 'vehicles',
  [STORAGE_KEYS.VEHICLE_LOGS]: 'vehicleLogs',
  [STORAGE_KEYS.NOTIFICATIONS]: 'notifications',
};

const SUBCOLLECTION_TO_KEY: Record<SubCollectionName, string> = Object.entries(
  KEY_TO_SUBCOLLECTION
).reduce(
  (acc, [k, v]) => {
    acc[v] = k;
    return acc;
  },
  {} as Record<SubCollectionName, string>
);

const sanitizeForSubcollection = (
  sub: SubCollectionName,
  item: any,
  homeId: string,
  membersList: FamilyMember[] = []
): Record<string, any> => {
  const id = sanitizeId(item.id, sub);
  switch (sub) {
    case 'members': {
      const m = item as FamilyMember & { uid?: string; userId?: string };
      return stripUndefined({
        id,
        homeId,
        uid: clampOptionalStr(m.uid || m.userId || (m.isCurrentUser ? auth.currentUser?.uid : undefined), 128),
        name: clampStr(m.name || 'عضو خانواده', 120),
        relation: clampStr(m.relation || 'عضو خانواده', 80),
        role: ['owner', 'admin', 'member', 'guest'].includes(m.role) ? m.role : 'member',
        avatar: clampImage(m.avatar, 480000),
        joinedDate: clampStr(m.joinedDate || '۱۴۰۳/۰۱/۰۱', 40),
        isCurrentUser: typeof m.isCurrentUser === 'boolean' ? m.isCurrentUser : undefined,
      });
    }
    case 'assets': {
      const a = item as Asset;
      return stripUndefined({
        id,
        homeId,
        name: clampStr(a.name || 'وسیله', 200),
        category: clampStr(a.category || 'general', 60),
        room: clampOptionalStr(a.room, 100),
        brand: clampOptionalStr(a.brand, 100),
        model: clampOptionalStr(a.model, 100),
        serialNumber: clampOptionalStr(a.serialNumber, 100),
        purchaseDate: clampOptionalStr(a.purchaseDate, 40),
        purchasePrice: typeof a.purchasePrice === 'number' ? a.purchasePrice : undefined,
        warrantyExpiryDate: clampOptionalStr(a.warrantyExpiryDate, 40),
        status: ['active', 'in_repair', 'retired'].includes(a.status) ? a.status : 'active',
        image: clampImage(a.image, 480000),
        notes: clampOptionalStr(a.notes, 1000),
        invoiceDocumentId: clampOptionalStr(a.invoiceDocumentId, 128),
        maintenanceCount: typeof a.maintenanceCount === 'number' ? a.maintenanceCount : undefined,
      });
    }
    case 'maintenance': {
      const m = item as MaintenanceIssue;
      return stripUndefined({
        id,
        homeId,
        assetId: clampOptionalStr(m.assetId, 128),
        assetName: clampOptionalStr(m.assetName, 160),
        title: clampStr(m.title || 'گزارش تعمیر', 200),
        description: clampOptionalStr(m.description, 1500),
        priority: ['low', 'normal', 'medium', 'high', 'urgent'].includes(m.priority)
          ? m.priority
          : 'normal',
        status: ['reported', 'scheduled', 'in_progress', 'completed', 'cancelled'].includes(
          m.status
        )
          ? m.status
          : 'reported',
        reportedDate: clampStr(m.reportedDate || '۱۴۰۳/۰۱/۰۱', 40),
        scheduledDate: clampOptionalStr(m.scheduledDate, 40),
        completedDate: clampOptionalStr(m.completedDate, 40),
        technicianName: clampOptionalStr(m.technicianName, 120),
        technicianPhone: clampOptionalStr(m.technicianPhone, 40),
        cost: typeof m.cost === 'number' ? m.cost : undefined,
        warrantyMonths: typeof m.warrantyMonths === 'number' ? m.warrantyMonths : undefined,
        notes: clampOptionalStr(m.notes, 1000),
        photos: Array.isArray(m.photos)
          ? m.photos.filter((p) => typeof p === 'string' && p.length < 150000).slice(0, 5)
          : undefined,
      });
    }
    case 'schedules': {
      const s = item as PeriodicMaintenanceSchedule;
      return stripUndefined({
        id,
        homeId,
        assetId: clampOptionalStr(s.assetId, 128),
        assetName: clampOptionalStr(s.assetName, 160),
        title: clampStr(s.title || 'سرویس دوره‌ای', 200),
        frequencyMonths: Math.max(1, Number(s.frequencyMonths) || 6),
        lastDoneDate: clampOptionalStr(s.lastDoneDate, 40),
        nextDueDate: clampStr(s.nextDueDate || '۱۴۰۴/۰۱/۰۱', 40),
        instructions: clampOptionalStr(s.instructions, 1000),
      });
    }
    case 'transactions': {
      const t = item as FinancialTransaction;
      return stripUndefined({
        id,
        homeId,
        type: t.type === 'income' ? 'income' : 'expense',
        category: clampStr(t.category || 'other', 60),
        title: clampStr(t.title || 'تراکنش', 200),
        amount: Math.max(0, Number(t.amount) || 0),
        date: clampStr(t.date || '۱۴۰۳/۰۱/۰۱', 40),
        paidByMemberId: clampOptionalStr(t.paidByMemberId, 128),
        paidByMemberName: clampOptionalStr(t.paidByMemberName, 120),
        paymentMethod: ['card', 'transfer', 'cash', 'auto'].includes(t.paymentMethod)
          ? t.paymentMethod
          : 'card',
        bankCardId: clampOptionalStr(t.bankCardId, 128),
        bankCardTitle: clampOptionalStr(t.bankCardTitle, 150),
        receiptDocumentId: clampOptionalStr(t.receiptDocumentId, 128),
        notes: clampOptionalStr(t.notes, 1000),
      });
    }
    case 'budgets': {
      const b = item as MonthlyBudget;
      return stripUndefined({
        id,
        homeId,
        month: clampStr(b.month || '۱۴۰۳/۰۱', 20),
        totalAllocated: Math.max(0, Number(b.totalAllocated) || 0),
        spentAmount: typeof b.spentAmount === 'number' ? b.spentAmount : undefined,
      });
    }
    case 'bankCards': {
      const c = item as BankCard;
      return stripUndefined({
        id,
        homeId,
        bankName: clampStr(c.bankName || 'بانک', 80),
        cardNumber: clampStr(c.cardNumber || '0000', 32),
        ownerName: clampStr(c.ownerName || 'صاحب کارت', 120),
        ownerType: clampOptionalStr(c.ownerType, 20),
        ownerNote: clampOptionalStr(c.ownerNote, 200),
        color: clampOptionalStr(c.color, 40),
      });
    }
    case 'documents': {
      const d = item as DocumentItem;
      return stripUndefined({
        id,
        homeId,
        title: clampStr(d.title || 'سند', 200),
        category: clampStr(d.category || 'other', 60),
        relatedAssetId: clampOptionalStr(d.relatedAssetId, 128),
        relatedAssetName: clampOptionalStr(d.relatedAssetName, 160),
        fileNumber: clampOptionalStr(d.fileNumber, 100),
        uploadDate: clampStr(d.uploadDate || '۱۴۰۳/۰۱/۰۱', 40),
        expiryDate: clampOptionalStr(d.expiryDate, 40),
        fileSize: clampOptionalStr(d.fileSize, 40),
        fileUrl: clampImage(d.fileUrl, 480000),
        notes: clampOptionalStr(d.notes, 1000),
      });
    }
    case 'shopping': {
      const s = item as ShoppingItem;
      return stripUndefined({
        id,
        homeId,
        title: clampStr(s.title || 'کالا', 200),
        category: clampStr(s.category || 'supermarket', 60),
        quantity: Math.max(0, Number(s.quantity) || 1),
        unit: clampStr(s.unit || 'عدد', 40),
        estimatedPrice: typeof s.estimatedPrice === 'number' ? s.estimatedPrice : undefined,
        actualPrice: typeof s.actualPrice === 'number' ? s.actualPrice : undefined,
        listGroup: clampOptionalStr(s.listGroup, 120),
        createdAt: clampOptionalStr(s.createdAt, 60),
        isPurchased: Boolean(s.isPurchased),
        purchasedAt: clampOptionalStr(s.purchasedAt, 60),
        priority: ['low', 'normal', 'medium', 'high', 'urgent'].includes(s.priority)
          ? s.priority
          : 'normal',
        assignedMemberId: clampOptionalStr(s.assignedMemberId, 128),
        assignedMemberName: clampOptionalStr(s.assignedMemberName, 120),
      });
    }
    case 'warehouses': {
      const w = item as Warehouse;
      return stripUndefined({
        id,
        homeId,
        name: clampStr(w.name || 'انبار', 120),
        description: clampOptionalStr(w.description, 300),
        isDefault: typeof w.isDefault === 'boolean' ? w.isDefault : undefined,
      });
    }
    case 'inventory': {
      const inv = item as InventoryItem;
      return stripUndefined({
        id,
        homeId,
        warehouseId: clampOptionalStr(inv.warehouseId, 128),
        title: clampStr(inv.title || 'کالا', 200),
        category: clampOptionalStr(inv.category, 80),
        quantity: Math.max(0, Number(inv.quantity) || 0),
        minThreshold: Math.max(0, Number(inv.minThreshold) || 0),
        unit: clampStr(inv.unit || 'عدد', 40),
        location: clampOptionalStr(inv.location, 120),
        isLowStock: Boolean(inv.isLowStock),
        buyerMemberId: clampOptionalStr(inv.buyerMemberId, 128),
        buyerMemberName: clampOptionalStr(inv.buyerMemberName, 120),
      });
    }
    case 'utilities': {
      const u = item as UtilityService;
      return stripUndefined({
        id,
        homeId,
        serviceType: clampStr(u.serviceType || 'electricity', 80),
        title: clampStr(u.title || 'قبض', 200),
        billingId: clampOptionalStr(u.billingId, 80),
        paymentId: clampOptionalStr(u.paymentId, 80),
        provider: clampOptionalStr(u.provider, 120),
        period: clampOptionalStr(u.period, 80),
        billAmount: Math.max(0, Number(u.billAmount) || 0),
        dueDate: clampStr(u.dueDate || '۱۴۰۳/۰۱/۰۱', 40),
        paymentStatus: ['paid', 'unpaid', 'overdue'].includes(u.paymentStatus)
          ? u.paymentStatus
          : 'unpaid',
        paidAt: clampOptionalStr(u.paidAt, 60),
        receiptNumber: clampOptionalStr(u.receiptNumber, 100),
        receiptImage: clampImage(u.receiptImage, 480000),
        autoPayEnabled: typeof u.autoPayEnabled === 'boolean' ? u.autoPayEnabled : undefined,
      });
    }
    case 'serviceTypes': {
      const st = item as CustomServiceType;
      return stripUndefined({
        id,
        homeId,
        label: clampStr(st.label || 'خدمت', 100),
        iconName: clampOptionalStr(st.iconName, 60),
        colorClass: clampOptionalStr(st.colorClass, 120),
      });
    }
    case 'tasks': {
      const t = item as TaskItem & { assignedToUid?: string };
      const matchedMember = membersList.find(
        (m) =>
          m.id === t.assignedToMemberId ||
          (m.name && t.assignedToMemberName && m.name.trim() === t.assignedToMemberName.trim())
      ) as (FamilyMember & { uid?: string }) | undefined;
      return stripUndefined({
        id,
        homeId,
        title: clampStr(t.title || 'وظیفه', 240),
        assignedToMemberId: clampStr(t.assignedToMemberId || 'all', 128),
        assignedToMemberName: clampStr(t.assignedToMemberName || 'همه اعضای خانواده', 120),
        assignedToUid: clampOptionalStr(t.assignedToUid || matchedMember?.uid, 128),
        priority: ['low', 'normal', 'medium', 'high', 'urgent'].includes(t.priority)
          ? t.priority
          : 'normal',
        dueDate: clampStr(t.dueDate || '۱۴۰۳/۰۱/۰۱', 40),
        isCompleted: Boolean(t.isCompleted),
        completedAt: clampOptionalStr(t.completedAt, 60),
        category: clampOptionalStr(t.category, 80),
      });
    }
    case 'reminders': {
      const r = item as ReminderItem;
      return stripUndefined({
        id,
        homeId,
        type: [
          'bill',
          'maintenance',
          'warranty',
          'document',
          'shopping',
          'task',
          'installment',
          'vehicle',
        ].includes(r.type)
          ? r.type
          : 'task',
        title: clampStr(r.title || 'یادآور', 200),
        description: clampOptionalStr(r.description, 600),
        dueDate: clampStr(r.dueDate || '۱۴۰۳/۰۱/۰۱', 40),
        isDismissed: Boolean(r.isDismissed),
        urgency: r.urgency === 'urgent' ? 'urgent' : 'normal',
        targetModule: clampOptionalStr(r.targetModule, 40),
      });
    }
    case 'installments': {
      const ins = item as InstallmentPlan;
      return stripUndefined({
        id,
        homeId,
        title: clampStr(ins.title || 'قسط', 200),
        category: clampStr(ins.category || 'other', 60),
        lenderName: clampOptionalStr(ins.lenderName, 120),
        totalAmount: Math.max(0, Number(ins.totalAmount) || 0),
        installmentAmount: Math.max(0, Number(ins.installmentAmount) || 0),
        totalInstallments: Math.max(1, Number(ins.totalInstallments) || 1),
        paidInstallments: Math.max(0, Number(ins.paidInstallments) || 0),
        startDate: clampStr(ins.startDate || '۱۴۰۳/۰۱/۰۱', 40),
        nextDueDate: clampStr(ins.nextDueDate || '۱۴۰۳/۰۱/۰۱', 40),
        lastPaidDate: clampOptionalStr(ins.lastPaidDate, 40),
        autoRecordExpense: Boolean(ins.autoRecordExpense),
        status: ['active', 'completed', 'paused'].includes(ins.status) ? ins.status : 'active',
        notes: clampOptionalStr(ins.notes, 1000),
      });
    }
    case 'vehicles': {
      const v = item as Vehicle;
      return stripUndefined({
        id,
        homeId,
        name: clampStr(v.name || 'خودرو', 150),
        vehicleType: clampStr(v.vehicleType || 'sedan', 40),
        brand: clampStr(v.brand || '', 80),
        model: clampStr(v.model || '', 80),
        year: clampOptionalStr(v.year, 20),
        plateNumber: clampStr(v.plateNumber || '', 40),
        color: clampOptionalStr(v.color, 40),
        fuelType: clampStr(v.fuelType || 'petrol', 30),
        currentMileageKm: Math.max(0, Number(v.currentMileageKm) || 0),
        nextOilChangeKm: typeof v.nextOilChangeKm === 'number' ? v.nextOilChangeKm : undefined,
        nextServiceDate: clampOptionalStr(v.nextServiceDate, 40),
        thirdPartyInsuranceExpiry: clampOptionalStr(v.thirdPartyInsuranceExpiry, 40),
        bodyInsuranceExpiry: clampOptionalStr(v.bodyInsuranceExpiry, 40),
        technicalInspectionExpiry: clampOptionalStr(v.technicalInspectionExpiry, 40),
        fuelCardNumber: clampOptionalStr(v.fuelCardNumber, 60),
        driverMemberName: clampOptionalStr(v.driverMemberName, 120),
        notes: clampOptionalStr(v.notes, 1000),
      });
    }
    case 'vehicleLogs': {
      const vl = item as VehicleServiceLog;
      return stripUndefined({
        id,
        homeId,
        vehicleId: clampStr(vl.vehicleId || '', 128),
        vehicleName: clampStr(vl.vehicleName || 'خودرو', 150),
        mainGroup: clampStr(vl.mainGroup || 'periodic_service', 40),
        category: clampStr(vl.category || 'other', 60),
        title: clampStr(vl.title || 'سرویس خودرو', 200),
        date: clampStr(vl.date || '۱۴۰۳/۰۱/۰۱', 40),
        mileageKm: typeof vl.mileageKm === 'number' ? vl.mileageKm : undefined,
        nextDueMileageKm: typeof vl.nextDueMileageKm === 'number' ? vl.nextDueMileageKm : undefined,
        nextDueDate: clampOptionalStr(vl.nextDueDate, 40),
        cost: Math.max(0, Number(vl.cost) || 0),
        serviceCenterName: clampOptionalStr(vl.serviceCenterName, 120),
        recordAsExpense: typeof vl.recordAsExpense === 'boolean' ? vl.recordAsExpense : undefined,
        notes: clampOptionalStr(vl.notes, 1000),
      });
    }
    case 'notifications': {
      const n = item as AppNotification;
      return stripUndefined({
        id,
        homeId,
        title: clampStr(n.title || 'اعلان', 200),
        message: clampStr(n.message || '', 1000),
        senderName: clampOptionalStr(n.senderName, 120),
        targetMemberId: clampOptionalStr(n.targetMemberId, 128),
        targetMemberName: clampOptionalStr(n.targetMemberName, 120),
        targetModule: clampOptionalStr(n.targetModule, 40),
        targetItemId: clampOptionalStr(n.targetItemId, 128),
        timestamp: clampStr(n.timestamp || new Date().toISOString(), 60),
        type: clampStr(n.type || 'system', 60),
      });
    }
    case 'recurringTemplates': {
      const rt = item as RecurringTemplate;
      return stripUndefined({
        id,
        homeId,
        title: clampStr(rt.title || 'هزینه تکرارشونده', 200),
        kind: rt.kind === 'bill' ? 'bill' : 'expense',
        category: clampStr(rt.category || 'other', 60),
        amount: Math.max(0, Number(rt.amount) || 0),
        dayOfMonth: Math.min(29, Math.max(1, Number(rt.dayOfMonth) || 1)),
        provider: clampOptionalStr(rt.provider, 120),
        billingId: clampOptionalStr(rt.billingId, 80),
        paymentId: clampOptionalStr(rt.paymentId, 80),
        notes: clampOptionalStr(rt.notes, 1000),
        autoGenerate: Boolean(rt.autoGenerate),
        isActive: rt.isActive !== false,
        lastGeneratedMonth: clampOptionalStr(rt.lastGeneratedMonth, 30),
        createdAt: clampStr(rt.createdAt || '۱۴۰۳/۰۱/۰۱', 60),
      });
    }
    case 'calendarNotes': {
      const cn = item as CalendarNote;
      return stripUndefined({
        id,
        homeId,
        date: clampStr(cn.date || '۱۴۰۳/۰۱/۰۱', 40),
        eventId: clampOptionalStr(cn.eventId, 128),
        eventTitle: clampOptionalStr(cn.eventTitle, 200),
        note: clampStr(cn.note || '', 1000),
        authorName: clampStr(cn.authorName || 'عضو خانواده', 120),
        createdAt: clampStr(cn.createdAt || new Date().toISOString(), 60),
      });
    }
  }
};

// -----------------------------------------------------------------------------
// Active Listeners & Diff Cache
// -----------------------------------------------------------------------------
let unsubHomes: Unsubscribe | null = null;
const homeSubUnsubs = new Map<string, Unsubscribe[]>();
// Stores last synced JSON map by key: `${homeId}::${subcollection}` -> Map<docId, jsonStr>
const cloudMirrorCache = new Map<string, Map<string, string>>();
// Stores aggregated cloud docs across user homes for merging into localStorage
const cloudDataByHome = new Map<string, Partial<Record<SubCollectionName, any[]>>>();
let activeHomeDocs: Array<Home & { memberUids: string[]; adminUids: string[] }> = [];
const initializedNotifHomes = new Set<string>();
const seenCloudNotifIds = new Set<string>();

const cleanupSubListeners = () => {
  if (unsubHomes) {
    unsubHomes();
    unsubHomes = null;
  }
  homeSubUnsubs.forEach((list) => list.forEach((u) => u()));
  homeSubUnsubs.clear();
  cloudDataByHome.clear();
  initializedNotifHomes.clear();
  seenCloudNotifIds.clear();
};

const flushCloudSubcollectionToLocal = (sub: SubCollectionName) => {
  const storageKey = SUBCOLLECTION_TO_KEY[sub];
  if (!storageKey) return;

  const cloudItems: any[] = [];
  const syncedHomeIds = new Set<string>();
  cloudDataByHome.forEach((homeMap, hId) => {
    syncedHomeIds.add(hId);
    const arr = homeMap[sub];
    if (Array.isArray(arr)) {
      cloudItems.push(...arr);
    }
  });

  // Preserve items belonging to local-only homes not yet synced
  const localCurrent = readStoredRaw<any[]>(storageKey, []);
  const localOnlyItems = localCurrent.filter(
    (item) => item?.homeId && !syncedHomeIds.has(item.homeId)
  );

  const mergedCloudItems =
    sub === 'members'
      ? cloudItems.map((cm) => {
          const localMatch = localCurrent.find(
            (lm) => lm?.id === cm?.id && lm?.homeId === cm?.homeId
          );
          const resolvedUid = cm?.uid || localMatch?.userId || localMatch?.uid;
          return {
            ...cm,
            ...(resolvedUid ? { uid: resolvedUid, userId: localMatch?.userId || resolvedUid } : {}),
            ...(localMatch?.username ? { username: localMatch.username } : {}),
            email: cm?.email ?? localMatch?.email ?? '',
            phone: cm?.phone ?? localMatch?.phone ?? '',
          };
        })
      : cloudItems;

  mirrorStorageKeyFromCloud(storageKey, [...mergedCloudItems, ...localOnlyItems]);
  scheduleServerSyncPush({ allowInCloudMode: true });
};

const attachHomeSubcollections = (homeId: string) => {
  if (homeSubUnsubs.has(homeId)) return;
  const subs: SubCollectionName[] = Object.values(KEY_TO_SUBCOLLECTION);
  const unsubs: Unsubscribe[] = [];

  subs.forEach((sub) => {
    const colPath = `homes/${homeId}/${sub}`;
    const unsub = onSnapshot(
      collection(db, 'homes', homeId, sub),
      (snapshot) => {
        const docs = snapshot.docs.map((d) => d.data());
        const cacheKey = `${homeId}::${sub}`;
        const docCache = new Map<string, string>();
        snapshot.docs.forEach((d) => {
          docCache.set(d.id, JSON.stringify(d.data()));
        });
        cloudMirrorCache.set(cacheKey, docCache);

        const existingMap = cloudDataByHome.get(homeId) || {};
        existingMap[sub] = docs;
        cloudDataByHome.set(homeId, existingMap);

        flushCloudSubcollectionToLocal(sub);

        if (sub === 'notifications' && typeof window !== 'undefined') {
          const isInitialBatch = !initializedNotifHomes.has(homeId);
          if (isInitialBatch) {
            initializedNotifHomes.add(homeId);
            snapshot.docs.forEach((d) => seenCloudNotifIds.add(d.id));
          } else {
            snapshot.docChanges().forEach((change) => {
              if (change.type === 'added' && !seenCloudNotifIds.has(change.doc.id)) {
                seenCloudNotifIds.add(change.doc.id);
                try {
                  window.dispatchEvent(
                    new CustomEvent('homeyar:notification', { detail: change.doc.data() })
                  );
                } catch {
                  // Ignore event dispatch errors
                }
              }
            });
          }
        }

        emitCloudState({
          lastSyncedAt: new Date().toISOString(),
          isSyncing: false,
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
    );
    unsubs.push(unsub);
  });

  homeSubUnsubs.set(homeId, unsubs);
};

// -----------------------------------------------------------------------------
// User Profile & Preferences Sync
// -----------------------------------------------------------------------------
export const syncUserPreferencesToCloud = async (
  uid: string,
  prefs: {
    displayName?: string;
    language?: AppLanguage;
    theme?: PanelTheme;
    themeMode?: ThemeMode;
    avatar?: string;
    email?: string;
  }
) => {
  if (!uid || !auth.currentUser) return;
  const now = new Date().toISOString();
  const userRef = doc(db, 'users', uid);

  try {
    const existingSnap = await getDoc(userRef);
    const currentData = existingSnap.exists() ? existingSnap.data() : {};
    const payload = stripUndefined({
      uid,
      displayName: clampStr(prefs.displayName || currentData.displayName || 'کاربر خانه‌یار', 120),
      language: (prefs.language || currentData.language || 'fa') as AppLanguage,
      theme: normalizePanelTheme(prefs.theme || currentData.theme),
      themeMode: normalizeThemeMode(prefs.themeMode || currentData.themeMode),
      avatar: clampImage(prefs.avatar ?? currentData.avatar),
      createdAt: currentData.createdAt || now,
      updatedAt: now,
    });
    await setDoc(userRef, payload);

    if (prefs.email) {
      await setDoc(
        doc(db, 'users', uid, 'private', 'info'),
        stripUndefined({
          uid,
          email: clampStr(prefs.email, 200),
          updatedAt: now,
        }),
        { merge: true }
      );
    }
  } catch (error) {
    console.warn('Could not sync user preferences to cloud:', error);
  }
};

// -----------------------------------------------------------------------------
// Initial Local-to-Cloud Migration on First Google Sign-In
// -----------------------------------------------------------------------------
const buildSanitizedHomeDoc = (h: Home, ownerUid: string, existingDoc?: any) => {
  const memberUids: string[] = Array.isArray(existingDoc?.memberUids)
    ? Array.from(new Set([...existingDoc.memberUids, ownerUid])).slice(0, 30)
    : [ownerUid];
  const adminUids: string[] = Array.isArray(existingDoc?.adminUids)
    ? Array.from(new Set([...existingDoc.adminUids, ownerUid])).slice(0, 15)
    : [ownerUid];

  return stripUndefined({
    id: sanitizeId(h.id, 'home'),
    name: clampStr(h.name || 'خانه من', 150),
    type: ['apartment', 'villa', 'townhouse', 'other'].includes(h.type) ? h.type : 'apartment',
    address: clampOptionalStr(h.address, 400),
    city: clampOptionalStr(h.city, 100),
    areaSqm: typeof h.areaSqm === 'number' ? h.areaSqm : undefined,
    postalCode: clampOptionalStr(h.postalCode, 30),
    ownerId: existingDoc?.ownerId || ownerUid,
    ownerName: clampStr(h.ownerName || 'مالک خانه', 120),
    userRole: clampOptionalStr(h.userRole || 'owner', 20),
    image: clampImage(h.image, 480000),
    notes: clampOptionalStr(h.notes, 1000),
    createdAt: clampStr(h.createdAt || '۱۴۰۳/۰۱/۰۱', 60),
    updatedAt: new Date().toISOString(),
    memberUids,
    adminUids,
  });
};

const getLocalHomesOwnedByCurrentUser = (user: User): Home[] => {
  const existingSession = readStoredRaw<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
  const allLocal = readStoredRaw<Home[]>(STORAGE_KEYS.HOMES, []);
  return allLocal.filter(
    (h) =>
      !isLegacyDemoHome(h) &&
      (h.ownerId === user.uid ||
        (existingSession?.userId && h.ownerId === existingSession.userId) ||
        !h.ownerId)
  );
};

const migrateLocalHomesToFirestore = async (user: User) => {
  const ownedHomes = getLocalHomesOwnedByCurrentUser(user);
  if (ownedHomes.length === 0) return;

  // Ensure at most 1 untouched default home is migrated if there are multiple empty defaults
  const untouched = ownedHomes.filter((h) => isUntouchedDefaultHome(h));
  const localHomes =
    untouched.length > 1 && untouched.length === ownedHomes.length
      ? [ownedHomes[0]]
      : ownedHomes;

  emitCloudState({ isSyncing: true });
  const localMembers = readStoredRaw<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);

  try {
    for (const h of localHomes) {
      const safeHomeId = sanitizeId(h.id, 'home');
      const homeRef = doc(db, 'homes', safeHomeId);
      const homePayload = buildSanitizedHomeDoc(
        { ...h, id: safeHomeId, ownerId: user.uid, ownerName: user.displayName || h.ownerName },
        user.uid
      );
      await setDoc(homeRef, homePayload);

      // Push all subcollections for this home in batches of <= 400 ops
      const subs = Object.entries(KEY_TO_SUBCOLLECTION) as Array<[string, SubCollectionName]>;
      let batch = writeBatch(db);
      let opCount = 0;

      const homeMembers = localMembers.filter((m) => m.homeId === h.id);

      for (const [storageKey, subName] of subs) {
        const rows = readStoredRaw<any[]>(storageKey, []).filter((r) => r?.homeId === h.id);
        for (const row of rows) {
          const safeDocId = sanitizeId(row.id, subName);
          const sanitized = sanitizeForSubcollection(subName, { ...row, id: safeDocId }, safeHomeId, homeMembers);
          batch.set(doc(db, 'homes', safeHomeId, subName, safeDocId), sanitized);
          opCount += 1;
          if (opCount >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            opCount = 0;
          }
        }
      }

      if (opCount > 0) {
        await batch.commit();
      }
    }
    emitCloudState({ lastSyncedAt: new Date().toISOString(), isSyncing: false });
  } catch (error) {
    emitCloudState({ isSyncing: false });
    handleFirestoreError(error, OperationType.WRITE, 'homes');
  }
};

// -----------------------------------------------------------------------------
// Live Local -> Cloud Diff Writer
// -----------------------------------------------------------------------------
const handleLocalStorageMutation = async (storageKey: string, value: unknown) => {
  const user = auth.currentUser;
  if (!user) return;

  if (storageKey === STORAGE_KEYS.LANGUAGE) {
    await syncUserPreferencesToCloud(user.uid, { language: value as AppLanguage });
    return;
  }
  if (storageKey === STORAGE_KEYS.THEME) {
    await syncUserPreferencesToCloud(user.uid, { theme: normalizePanelTheme(value as string) });
    return;
  }
  if (storageKey === STORAGE_KEYS.THEME_MODE) {
    await syncUserPreferencesToCloud(user.uid, { themeMode: normalizeThemeMode(value as string) });
    return;
  }

  if (storageKey === STORAGE_KEYS.HOMES && Array.isArray(value)) {
    const homesList = value as Home[];
    const currentCloudIds = new Set(activeHomeDocs.map((h) => h.id));
    const localIds = new Set(homesList.map((h) => sanitizeId(h.id, 'home')));

    for (const h of homesList) {
      const safeHomeId = sanitizeId(h.id, 'home');
      const existingCloud = activeHomeDocs.find((c) => c.id === safeHomeId);
      const nextDoc = buildSanitizedHomeDoc(h, user.uid, existingCloud);
      const cached = cloudMirrorCache.get(`homes::${safeHomeId}`)?.get(safeHomeId);
      if (JSON.stringify(nextDoc) !== cached) {
        try {
          await setDoc(doc(db, 'homes', safeHomeId), nextDoc);
        } catch (err) {
          console.warn('Firestore home sync error:', err);
        }
      }
    }

    for (const oldId of currentCloudIds) {
      if (!localIds.has(oldId)) {
        try {
          await deleteDoc(doc(db, 'homes', oldId));
        } catch (err) {
          console.warn('Firestore home delete error:', err);
        }
      }
    }
    return;
  }

  const subName = KEY_TO_SUBCOLLECTION[storageKey];
  if (!subName || !Array.isArray(value)) return;

  const allItems = value as any[];
  const localMembers = readStoredRaw<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);

  // Group items by synced homeId
  const syncedHomeIds = new Set(activeHomeDocs.map((h) => h.id));
  if (syncedHomeIds.size === 0) return;

  for (const homeId of syncedHomeIds) {
    const cacheKey = `${homeId}::${subName}`;
    const prevMap = cloudMirrorCache.get(cacheKey) || new Map<string, string>();
    const homeItems = allItems.filter((item) => sanitizeId(item?.homeId || '', 'home') === homeId);
    const homeMembers = localMembers.filter((m) => sanitizeId(m.homeId, 'home') === homeId);

    const nextIds = new Set<string>();
    for (const row of homeItems) {
      const safeDocId = sanitizeId(row.id, subName);
      nextIds.add(safeDocId);
      const sanitized = sanitizeForSubcollection(subName, { ...row, id: safeDocId }, homeId, homeMembers);
      const serialized = JSON.stringify(sanitized);
      if (prevMap.get(safeDocId) !== serialized) {
        const docRef = doc(db, 'homes', homeId, subName, safeDocId);
        try {
          const prevRaw = prevMap.get(safeDocId);
          if (prevRaw) {
            const prevObj = JSON.parse(prevRaw);
            const changedFields: Record<string, any> = {};
            Object.keys(sanitized).forEach((k) => {
              if (JSON.stringify(sanitized[k]) !== JSON.stringify(prevObj[k])) {
                changedFields[k] = sanitized[k];
              }
            });
            if (Object.keys(changedFields).length > 0) {
              await updateDoc(docRef, changedFields);
            }
          } else {
            await setDoc(docRef, sanitized);
          }
          prevMap.set(safeDocId, serialized);
          cloudMirrorCache.set(cacheKey, prevMap);
        } catch (err) {
          console.warn(`Firestore sync write failed for homes/${homeId}/${subName}/${safeDocId}:`, err);
        }
      }
    }

    // Handle deletions
    for (const [prevId] of prevMap.entries()) {
      if (!nextIds.has(prevId)) {
        try {
          await deleteDoc(doc(db, 'homes', homeId, subName, prevId));
          prevMap.delete(prevId);
        } catch (err) {
          console.warn(`Firestore sync delete failed for homes/${homeId}/${subName}/${prevId}:`, err);
        }
      }
    }
  }
};

// -----------------------------------------------------------------------------
// Cloud Invite Helpers (Shared Across Web & Android)
// -----------------------------------------------------------------------------
const codeToInviteDocId = (rawCode: string): string => {
  const clean = rawCode.trim();
  const hex = Array.from(clean)
    .map((ch) => ch.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase())
    .join('');
  return `INV_${hex}`.slice(0, 80);
};

export const createInviteInFirestore = async (invite: InviteToken): Promise<void> => {
  const user = auth.currentUser;
  if (!user) return;
  const code = invite.code.trim();
  const docId = codeToInviteDocId(code);
  const payload = stripUndefined({
    code,
    homeId: sanitizeId(invite.homeId, 'home'),
    homeName: clampStr(invite.homeName || 'خانه‌یار', 150),
    role: invite.role,
    relation: clampStr(invite.relation, 80),
    invitedName: clampOptionalStr(invite.invitedName, 120),
    createdByUid: user.uid,
    createdByName: clampStr(invite.createdByName, 120),
    createdAt: clampStr(invite.createdAt, 60),
    redeemedCount: Number(invite.redeemedCount) || 0,
  });
  try {
    await setDoc(doc(db, 'invites', docId), payload);
  } catch (err) {
    console.warn('Could not save invite to Firestore:', err);
  }
};

export const updateInviteInFirestore = async (invite: InviteToken): Promise<void> => {
  const user = auth.currentUser;
  if (!user) return;
  const code = invite.code.trim();
  const docId = codeToInviteDocId(code);
  const patch = stripUndefined({
    role: invite.role,
    relation: clampStr(invite.relation, 80),
    invitedName: clampOptionalStr(invite.invitedName, 120),
  });
  try {
    await updateDoc(doc(db, 'invites', docId), patch);
  } catch (err) {
    console.warn('Could not update invite in Firestore:', err);
  }
};

export const deleteInviteFromFirestore = async (rawCode: string): Promise<void> => {
  const user = auth.currentUser;
  if (!user) return;
  const code = rawCode.trim();
  if (!code) return;
  const docId = codeToInviteDocId(code);
  try {
    await deleteDoc(doc(db, 'invites', docId));
  } catch (err) {
    console.warn('Could not delete invite from Firestore:', err);
  }
};

export const lookupInviteInFirestore = async (rawCode: string): Promise<InviteToken | null> => {
  if (!auth.currentUser) return null;
  const code = rawCode.trim();
  if (!code) return null;
  const docId = codeToInviteDocId(code);
  try {
    const snap = await getDoc(doc(db, 'invites', docId));
    if (snap.exists()) return snap.data() as InviteToken;
    // Legacy uppercase docId fallback
    if (/^[A-Za-z0-9_-]+$/.test(code)) {
      const legacySnap = await getDoc(doc(db, 'invites', code.toUpperCase()));
      return legacySnap.exists() ? (legacySnap.data() as InviteToken) : null;
    }
    return null;
  } catch {
    return null;
  }
};

export const redeemInviteInFirestore = async (rawCode: string): Promise<boolean> => {
  const user = auth.currentUser;
  if (!user) return false;
  const code = rawCode.trim();
  let docId = codeToInviteDocId(code);
  try {
    let invSnap = await getDoc(doc(db, 'invites', docId));
    if (!invSnap.exists() && /^[A-Za-z0-9_-]+$/.test(code)) {
      docId = code.toUpperCase();
      invSnap = await getDoc(doc(db, 'invites', docId));
    }
    if (!invSnap.exists()) return false;
    const inv = invSnap.data() as InviteToken;
    const homeRef = doc(db, 'homes', inv.homeId);
    const homeSnap = await getDoc(homeRef);
    if (homeSnap.exists()) {
      const hData = homeSnap.data();
      const memberUids: string[] = Array.isArray(hData.memberUids) ? hData.memberUids : [];
      if (!memberUids.includes(user.uid)) {
        await updateDoc(homeRef, {
          memberUids: [...memberUids, user.uid],
          lastInviteCode: docId,
          updatedAt: new Date().toISOString(),
        });
      }
      await updateDoc(doc(db, 'invites', docId), {
        redeemedCount: (Number(inv.redeemedCount) || 0) + 1,
      });
    }
    return true;
  } catch (err) {
    console.warn('Firestore invite redemption failed:', err);
    return false;
  }
};

// -----------------------------------------------------------------------------
// Bootstrap Lifecycle
// -----------------------------------------------------------------------------
let initialized = false;

const isLegacyDemoHome = (h: Partial<Home> & { id?: string }): boolean => {
  if (!h?.id) return false;
  if (h.id === 'home_1' && typeof h.name === 'string' && h.name.includes('نیلوفر')) return true;
  if (h.id === 'home_2' && typeof h.name === 'string' && h.name.includes('کردان')) return true;
  return false;
};

const resetCloudHomesForUser = async (cleanHome: Home, ownerMember: FamilyMember | null) => {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'homes'), where('ownerId', '==', user.uid))
    );
    for (const hDoc of existingSnap.docs) {
      await deleteDoc(doc(db, 'homes', hDoc.id));
    }
    const safeId = sanitizeId(cleanHome.id, 'home');
    await setDoc(doc(db, 'homes', safeId), buildSanitizedHomeDoc(cleanHome, user.uid));
    if (ownerMember) {
      const memId = sanitizeId(ownerMember.id, 'members');
      await setDoc(
        doc(db, 'homes', safeId, 'members', memId),
        sanitizeForSubcollection('members', ownerMember, safeId, [ownerMember])
      );
    }
  } catch (err) {
    console.warn('Could not reset cloud homes:', err);
  }
};

export const initFirebaseSync = (): (() => void) => {
  if (initialized) return () => {};
  initialized = true;

  registerCloudWriteHook((key, value) => {
    void handleLocalStorageMutation(key, value);
  });

  registerCloudActionHooks({
    onLogout: () => {
      void signOutFirebase();
    },
    onCreateInvite: createInviteInFirestore,
    onUpdateInvite: updateInviteInFirestore,
    onDeleteInvite: deleteInviteFromFirestore,
    onLookupInvite: lookupInviteInFirestore,
    onRedeemInvite: redeemInviteInFirestore,
    onResetCloudData: resetCloudHomesForUser,
    onRestoreCloudBackup: async () => {
      const user = auth.currentUser;
      if (user) {
        await migrateLocalHomesToFirestore(user);
      }
    },
    onUpdateUserProfile: async (payload) => {
      const user = auth.currentUser;
      if (!user) return;
      try {
        await updateProfile(user, {
          displayName: payload.name,
          ...(payload.avatar && /^https?:\/\//i.test(payload.avatar)
            ? { photoURL: payload.avatar }
            : {}),
        });
      } catch {
        // Optional Firebase Auth displayName update
      }
      await syncUserPreferencesToCloud(user.uid, {
        displayName: payload.name,
        email: payload.email || user.email || undefined,
        ...(payload.avatar ? { avatar: payload.avatar } : {}),
      });
    },
    onRefreshServerToken: async () => {
      try {
        await auth.authStateReady();
      } catch {
        // Ignore authStateReady failure and inspect auth.currentUser directly
      }
      const user = auth.currentUser;
      if (!user) return null;

      const exchangeIdToken = async (forceRefresh: boolean): Promise<string | null> => {
        const idToken = await user.getIdToken(forceRefresh);
        if (!idToken) return null;
        const tokenRes = await fetch('/api/auth/google-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
        if (!tokenRes.ok) return null;
        const tokenData = await tokenRes.json().catch(() => null);
        return typeof tokenData?.token === 'string' && tokenData.token ? tokenData.token : null;
      };

      try {
        let token = await exchangeIdToken(false);
        if (!token) {
          token = await exchangeIdToken(true);
        }
        if (token) {
          const existingSession = readStoredRaw<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
          const currentLang = readStoredRaw<AppLanguage>(STORAGE_KEYS.LANGUAGE, 'fa');
          const nextSession: AuthSession = existingSession
            ? {
                ...existingSession,
                token,
                loggedInAt: new Date().toISOString(),
              }
            : {
                userId: user.uid,
                name: user.displayName || user.email?.split('@')[0] || 'کاربر خانه‌یار',
                username: (user.email?.split('@')[0] || 'homeyar_user')
                  .toLowerCase()
                  .replace(/[^a-z0-9._-]/g, '_'),
                identifier: user.email || user.uid,
                language: currentLang,
                loggedInAt: new Date().toISOString(),
                token,
              };
          mirrorStorageKeyFromCloud(STORAGE_KEYS.AUTH_SESSION, nextSession);
        }
        return token;
      } catch {
        return null;
      }
    },
  });

  testFirestoreConnection().then((ok) => {
    emitCloudState({ isConnected: ok });
  });

  const unsubAuth = onAuthStateChanged(auth, async (user) => {
    cleanupSubListeners();

    const manualLogout =
      typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEYS.MANUAL_LOGOUT) === 'true';
    const currentLocalSession = readStoredRaw<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
    if (user && manualLogout && !currentLocalSession) {
      setCloudAuthActiveFlag(false);
      await signOutFirebase().catch(() => {});
      activeHomeDocs = [];
      emitCloudState({
        firebaseUid: null,
        firebaseEmail: null,
        firebaseDisplayName: null,
        isSyncing: false,
        syncedHomesCount: 0,
      });
      return;
    }

    setCloudAuthActiveFlag(Boolean(user));

    if (!user) {
      activeHomeDocs = [];
      emitCloudState({
        firebaseUid: null,
        firebaseEmail: null,
        firebaseDisplayName: null,
        isSyncing: false,
        syncedHomesCount: 0,
      });
      return;
    }

    emitCloudState({
      firebaseUid: user.uid,
      firebaseEmail: user.email,
      firebaseDisplayName: user.displayName,
      isConnected: true,
      isSyncing: true,
      error: null,
    });

    // Ensure session mirrors signed-in Google account and holds a server-verified fresh Bearer token
    let existingSession = readStoredRaw<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
    const sessionAgeMs = existingSession?.loggedInAt
      ? Date.now() - Date.parse(existingSession.loggedInAt)
      : Number.POSITIVE_INFINITY;
    let needsFreshToken =
      !existingSession ||
      existingSession.userId !== user.uid ||
      !existingSession.token ||
      !Number.isFinite(sessionAgeMs) ||
      sessionAgeMs > 5 * 24 * 60 * 60 * 1000;

    if (!needsFreshToken && existingSession?.token && navigator.onLine !== false) {
      try {
        const verifyRes = await fetch('/api/auth/session', {
          headers: { Authorization: `Bearer ${existingSession.token}` },
        });
        if (verifyRes.status === 401) {
          needsFreshToken = true;
        }
      } catch {
        // Offline / network glitch — keep local session intact
      }
    }

    if (needsFreshToken) {
      const currentLang = readStoredRaw<AppLanguage>(STORAGE_KEYS.LANGUAGE, 'fa');
      let serverToken: string | undefined = existingSession?.token;
      try {
        let idToken = await user.getIdToken(false);
        if (idToken) {
          let tokenRes = await fetch('/api/auth/google-session', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
          });
          if (tokenRes.status === 401) {
            idToken = await user.getIdToken(true);
            tokenRes = await fetch('/api/auth/google-session', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ idToken }),
            });
          }
          if (tokenRes.ok) {
            const tokenData = await tokenRes.json().catch(() => null);
            if (typeof tokenData?.token === 'string' && tokenData.token) {
              serverToken = tokenData.token;
            }
          }
        }
      } catch {
        // Optional when offline
      }

      const googleSession: AuthSession = {
        userId: user.uid,
        name: existingSession?.name || user.displayName || user.email?.split('@')[0] || 'کاربر خانه‌یار',
        username:
          existingSession?.username ||
          (user.email?.split('@')[0] || 'homeyar_user')
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, '_'),
        identifier: existingSession?.identifier || user.email || user.uid,
        language: existingSession?.language || currentLang,
        loggedInAt: serverToken ? new Date().toISOString() : existingSession?.loggedInAt || new Date().toISOString(),
        token: serverToken,
      };
      mirrorStorageKeyFromCloud(STORAGE_KEYS.AUTH_SESSION, googleSession);
      existingSession = googleSession;
    }

    let resolvedLang = readStoredRaw<AppLanguage>(STORAGE_KEYS.LANGUAGE, 'fa');
    let resolvedTheme = normalizePanelTheme(readStoredRaw<string>(STORAGE_KEYS.THEME, 'midnight_luxury'));
    let resolvedThemeMode = normalizeThemeMode(readStoredRaw<string>(STORAGE_KEYS.THEME_MODE, 'dark'));
    let hasCloudProfile = false;

    // Restore saved cloud preferences FIRST before pushing local defaults on second-device login
    try {
      const profileSnap = await getDoc(doc(db, 'users', user.uid));
      if (profileSnap.exists()) {
        hasCloudProfile = true;
        const pData = profileSnap.data();
        if (pData.language === 'fa' || pData.language === 'en') {
          resolvedLang = pData.language;
          mirrorStorageKeyFromCloud(STORAGE_KEYS.LANGUAGE, pData.language);
        }
        if (typeof pData.theme === 'string') {
          resolvedTheme = normalizePanelTheme(pData.theme);
          mirrorStorageKeyFromCloud(STORAGE_KEYS.THEME, resolvedTheme);
        }
        if (pData.themeMode === 'light' || pData.themeMode === 'dark' || pData.themeMode === 'system') {
          resolvedThemeMode = pData.themeMode;
          mirrorStorageKeyFromCloud(STORAGE_KEYS.THEME_MODE, pData.themeMode);
        }
      }
    } catch {
      // Ignore optional preference read failure
    }

    const currentLang = resolvedLang;
    await syncUserPreferencesToCloud(user.uid, {
      displayName: user.displayName || existingSession?.name || 'کاربر خانه‌یار',
      email: user.email || undefined,
      language: resolvedLang,
      theme: resolvedTheme,
      themeMode: resolvedThemeMode,
      avatar: user.photoURL || undefined,
      ...(!hasCloudProfile ? {} : {}),
    });

    let initialSnapshotHandled = false;
    let duplicateCleanupStarted = false;
    const homesQuery = query(
      collection(db, 'homes'),
      where('memberUids', 'array-contains', user.uid)
    );

    unsubHomes = onSnapshot(
      homesQuery,
      async (snapshot) => {
        if (!initialSnapshotHandled && snapshot.empty) {
          initialSnapshotHandled = true;
          const localHomes = getLocalHomesOwnedByCurrentUser(user);
          if (localHomes.length === 0) {
            ensureCleanHomeForUser({
              ownerId: user.uid,
              ownerName:
                user.displayName || user.email?.split('@')[0] || 'کاربر خانه‌یار',
              language: currentLang,
              email: user.email || undefined,
              forceCreateNew: true,
            });
          }
          await migrateLocalHomesToFirestore(user);
          return;
        }
        initialSnapshotHandled = true;

        const rawHomesFromCloud = snapshot.docs.map((d) => {
          const data = d.data() as Home & { memberUids: string[]; adminUids: string[] };
          const role =
            data.ownerId === user.uid
              ? 'owner'
              : data.adminUids?.includes(user.uid)
                ? 'admin'
                : (data.userRole || 'member');
          return { ...data, userRole: role };
        });

        // Remove any legacy demo seed homes previously uploaded in older sessions
        const legacyDemoCloudHomes = rawHomesFromCloud.filter(
          (h) => isLegacyDemoHome(h) && h.ownerId === user.uid
        );
        if (legacyDemoCloudHomes.length > 0) {
          legacyDemoCloudHomes.forEach((h) => {
            void deleteDoc(doc(db, 'homes', h.id)).catch(() => {});
          });
        }

        const homesFromCloud = rawHomesFromCloud.filter((h) => !isLegacyDemoHome(h));
        if (homesFromCloud.length === 0 && legacyDemoCloudHomes.length > 0) {
          ensureCleanHomeForUser({
            ownerId: user.uid,
            ownerName:
              user.displayName || user.email?.split('@')[0] || 'کاربر خانه‌یار',
            language: currentLang,
            email: user.email || undefined,
            forceCreateNew: true,
          });
          await migrateLocalHomesToFirestore(user);
          return;
        }

        // Clean up duplicate untouched empty default homes created in prior sessions
        const ownedDefaultHomes = homesFromCloud.filter(
          (h) => h.ownerId === user.uid && isUntouchedDefaultHome(h)
        );
        if (!duplicateCleanupStarted && ownedDefaultHomes.length > 1) {
          duplicateCleanupStarted = true;
          const hasNonDefaultOwnedHome = homesFromCloud.some(
            (h) => h.ownerId === user.uid && !isUntouchedDefaultHome(h)
          );
          const candidates = hasNonDefaultOwnedHome
            ? ownedDefaultHomes
            : ownedDefaultHomes.slice(1);
          void Promise.all(
            candidates.map(async (dup) => {
              try {
                const checkSubs: SubCollectionName[] = [
                  'assets',
                  'transactions',
                  'tasks',
                  'shopping',
                  'utilities',
                  'installments',
                  'vehicles',
                ];
                for (const sub of checkSubs) {
                  const snap = await getDocs(collection(db, 'homes', dup.id, sub));
                  if (!snap.empty) return;
                }
                await deleteDoc(doc(db, 'homes', dup.id));
              } catch {
                // Ignore optional cleanup failure
              }
            })
          );
        }

        activeHomeDocs = homesFromCloud;
        const homesCache = new Map<string, string>();
        snapshot.docs.forEach((d) => homesCache.set(d.id, JSON.stringify(d.data())));
        homesCache.forEach((v, k) => {
          const m = new Map<string, string>();
          m.set(k, v);
          cloudMirrorCache.set(`homes::${k}`, m);
        });

        if (homesFromCloud.length > 0) {
          mirrorStorageKeyFromCloud(STORAGE_KEYS.HOMES, homesFromCloud);
          const currentActive = readStoredRaw<string>(STORAGE_KEYS.ACTIVE_HOME_ID, '');
          if (!homesFromCloud.some((h) => h.id === currentActive)) {
            mirrorStorageKeyFromCloud(STORAGE_KEYS.ACTIVE_HOME_ID, homesFromCloud[0].id);
          }
          homesFromCloud.forEach((h) => attachHomeSubcollections(h.id));
          scheduleServerSyncPush({ allowInCloudMode: true });
        }

        emitCloudState({
          syncedHomesCount: homesFromCloud.length,
          lastSyncedAt: new Date().toISOString(),
          isSyncing: false,
        });
      },
      (error) => {
        emitCloudState({ isSyncing: false, error: error.message });
        handleFirestoreError(error, OperationType.LIST, 'homes');
      }
    );
  });

  return () => {
    unsubAuth();
    cleanupSubListeners();
  };
};

export const forceCloudResync = async () => {
  const user = auth.currentUser;
  if (!user) return;
  emitCloudState({ isSyncing: true });
  try {
    const snap = await getDocs(
      query(collection(db, 'homes'), where('memberUids', 'array-contains', user.uid))
    );
    if (snap.empty) {
      await migrateLocalHomesToFirestore(user);
    }
    emitCloudState({ lastSyncedAt: new Date().toISOString(), isSyncing: false });
  } catch (err: any) {
    emitCloudState({ isSyncing: false, error: err?.message || 'Sync failed' });
  }
};
