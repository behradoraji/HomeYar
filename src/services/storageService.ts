import {
  Home,
  FamilyMember,
  Asset,
  MaintenanceIssue,
  PeriodicMaintenanceSchedule,
  FinancialTransaction,
  MonthlyBudget,
  DocumentItem,
  ShoppingItem,
  InventoryItem,
  UtilityService,
  TaskItem,
  ReminderItem,
  CalendarNote,
  BankCard,
  CustomServiceType,
  AppNotification,
  AppLanguage,
  UserAccount,
  AuthSession,
  InviteToken,
  UserRole,
  Warehouse,
  PanelTheme,
  ThemeMode,
  CustomThemeOverrides,
  NotificationSettings,
  SecuritySettings,
  CategoryColorScope,
  InstallmentPlan,
  Vehicle,
  VehicleServiceLog,
  RecurringTemplate,
  NavigationModule,
} from '../types';
import {
  normalizePanelTheme,
  normalizeThemeMode,
} from '../utils/theme';
import { defaultHeroHomeImg } from '../utils/defaultAssets';
import {
  INITIAL_FAMILY_MEMBERS,
  INITIAL_ASSETS,
  INITIAL_MAINTENANCE_ISSUES,
  INITIAL_MAINTENANCE_SCHEDULES,
  INITIAL_FINANCIAL_TRANSACTIONS,
  INITIAL_MONTHLY_BUDGETS,
  INITIAL_DOCUMENTS,
  INITIAL_SHOPPING_ITEMS,
  INITIAL_INVENTORY_ITEMS,
  INITIAL_UTILITY_SERVICES,
  INITIAL_TASKS,
  INITIAL_REMINDERS,
  INITIAL_INSTALLMENTS,
  INITIAL_VEHICLES,
  INITIAL_VEHICLE_LOGS,
} from './initialData';

import {
  addPersianMonths,
  formatToPersianDateStr,
  getDaysUntilPersianDate,
  getTodayPersian,
  PERSIAN_MONTHS,
} from '../utils/persianDate';
import {
  enqueueStorageChange,
  mirrorSnapshotToServiceWorker,
} from './offlineSyncService';
import { auth } from '../firebase';

const STORAGE_KEYS = {
  ACTIVE_HOME_ID: 'homeyar_active_home_id',
  HOMES: 'homeyar_homes',
  MEMBERS: 'homeyar_members',
  ASSETS: 'homeyar_assets',
  MAINTENANCE: 'homeyar_maintenance',
  SCHEDULES: 'homeyar_schedules',
  TRANSACTIONS: 'homeyar_transactions',
  BUDGETS: 'homeyar_budgets',
  DOCUMENTS: 'homeyar_documents',
  SHOPPING: 'homeyar_shopping',
  INVENTORY: 'homeyar_inventory',
  UTILITIES: 'homeyar_utilities',
  RECURRING_TEMPLATES: 'homeyar_recurring_templates',
  TASKS: 'homeyar_tasks',
  REMINDERS: 'homeyar_reminders',
  CALENDAR_NOTES: 'homeyar_calendar_notes',
  INSTALLMENTS: 'homeyar_installments',
  VEHICLES: 'homeyar_vehicles',
  VEHICLE_LOGS: 'homeyar_vehicle_logs',
  BANK_CARDS: 'homeyar_bank_cards',
  BANK_NAMES: 'homeyar_bank_names',
  TASK_CATEGORIES: 'homeyar_task_categories',
  ROOMS: 'homeyar_rooms',
  SERVICE_TYPES: 'homeyar_service_types',
  NOTIFICATIONS: 'homeyar_notifications',
  USERS: 'homeyar_users',
  AUTH_SESSION: 'homeyar_auth_session',
  LANGUAGE: 'homeyar_language',
  INVITES: 'homeyar_invites',
  WAREHOUSES: 'homeyar_warehouses',
  THEME: 'homeyar_panel_theme',
  THEME_MODE: 'homeyar_panel_theme_mode',
  CUSTOM_THEME: 'homeyar_custom_theme_overrides',
  NOTIFICATION_SETTINGS: 'homeyar_notification_settings',
  SECURITY_SETTINGS: 'homeyar_security_settings',
  CATEGORY_COLORS: 'homeyar_category_colors',
  WIPED_FLAG: 'homeyar_wiped_clean',
  ONBOARDING_DISMISSED: 'homeyar_onboarding_dismissed',
  MANUAL_LOGOUT: 'homeyar_manual_logout',
};

// Event-driven reactive updates
type StorageListener = () => void;
const listeners: Set<StorageListener> = new Set();

export const subscribeToStorage = (listener: StorageListener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const notifyListeners = () => {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.error('Storage listener error:', e);
    }
  });
};

export { STORAGE_KEYS };

type CloudWriteHook = (key: string, value: unknown) => void;
let cloudWriteHook: CloudWriteHook | null = null;

export const registerCloudWriteHook = (hook: CloudWriteHook | null) => {
  cloudWriteHook = hook;
};

interface CloudActionHooks {
  onLogout?: () => void;
  onCreateInvite?: (invite: InviteToken) => Promise<void>;
  onUpdateInvite?: (invite: InviteToken) => Promise<void>;
  onDeleteInvite?: (code: string) => Promise<void>;
  onLookupInvite?: (code: string) => Promise<InviteToken | null>;
  onRedeemInvite?: (code: string) => Promise<boolean>;
  onResetCloudData?: (cleanHome: Home, ownerMember: FamilyMember | null) => Promise<void>;
  onRestoreCloudBackup?: () => Promise<void>;
  onUpdateUserProfile?: (payload: {
    name: string;
    email?: string;
    avatar?: string;
  }) => Promise<void>;
  onRefreshServerToken?: () => Promise<string | null>;
}
let cloudActionHooks: CloudActionHooks = {};

export const registerCloudActionHooks = (hooks: CloudActionHooks) => {
  cloudActionHooks = hooks;
};

let isMirroringFromCloud = false;
let isMirroringFromServer = false;
let cloudAuthActiveFlag = false;

export const setCloudAuthActiveFlag = (active: boolean) => {
  cloudAuthActiveFlag = active;
};

export interface ServerSyncStatus {
  state: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncedAt: string | null;
  homesCount: number;
  error?: string;
}

let serverSyncStatus: ServerSyncStatus = {
  state: 'idle',
  lastSyncedAt: null,
  homesCount: 0,
};

const serverSyncListeners = new Set<(s: ServerSyncStatus) => void>();

export const getServerSyncStatus = (): ServerSyncStatus => serverSyncStatus;

export const subscribeToServerSync = (cb: (s: ServerSyncStatus) => void): (() => void) => {
  serverSyncListeners.add(cb);
  cb(serverSyncStatus);
  return () => {
    serverSyncListeners.delete(cb);
  };
};

const emitServerSyncStatus = (patch: Partial<ServerSyncStatus>) => {
  serverSyncStatus = { ...serverSyncStatus, ...patch };
  serverSyncListeners.forEach((fn) => {
    try {
      fn(serverSyncStatus);
    } catch {
      // Ignore subscriber error
    }
  });
};

const SERVER_SYNCED_COLLECTION_KEYS: Array<[string, string]> = [
  ['assets', STORAGE_KEYS.ASSETS],
  ['maintenance', STORAGE_KEYS.MAINTENANCE],
  ['schedules', STORAGE_KEYS.SCHEDULES],
  ['transactions', STORAGE_KEYS.TRANSACTIONS],
  ['budgets', STORAGE_KEYS.BUDGETS],
  ['documents', STORAGE_KEYS.DOCUMENTS],
  ['shopping', STORAGE_KEYS.SHOPPING],
  ['warehouses', STORAGE_KEYS.WAREHOUSES],
  ['inventory', STORAGE_KEYS.INVENTORY],
  ['utilities', STORAGE_KEYS.UTILITIES],
  ['recurringTemplates', STORAGE_KEYS.RECURRING_TEMPLATES],
  ['serviceTypes', STORAGE_KEYS.SERVICE_TYPES],
  ['tasks', STORAGE_KEYS.TASKS],
  ['reminders', STORAGE_KEYS.REMINDERS],
  ['calendarNotes', STORAGE_KEYS.CALENDAR_NOTES],
  ['installments', STORAGE_KEYS.INSTALLMENTS],
  ['vehicles', STORAGE_KEYS.VEHICLES],
  ['vehicleLogs', STORAGE_KEYS.VEHICLE_LOGS],
  ['bankCards', STORAGE_KEYS.BANK_CARDS],
  ['notifications', STORAGE_KEYS.NOTIFICATIONS],
];

const SERVER_SYNC_MUTATION_KEY_SET = new Set<string>([
  STORAGE_KEYS.HOMES,
  STORAGE_KEYS.MEMBERS,
  ...SERVER_SYNCED_COLLECTION_KEYS.map(([, storageKey]) => storageKey),
]);

export class SessionExpiredError extends Error {
  code = 'INVALID_SESSION';
  constructor(
    message = 'نشست شما معتبر نیست یا منقضی شده است. لطفاً رمز عبور خود را مجدداً وارد کرده و نشست را تمدید کنید.'
  ) {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

const sessionExpiredListeners = new Set<() => void>();

export const subscribeToSessionExpired = (cb: () => void): (() => void) => {
  sessionExpiredListeners.add(cb);
  return () => {
    sessionExpiredListeners.delete(cb);
  };
};

export const emitSessionExpired = () => {
  sessionExpiredListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore subscriber errors
    }
  });
};

let serverRefreshPromise: Promise<string | null> | null = null;
let interactiveRefreshPromise: Promise<string | null> | null = null;
let interactiveRefreshResolver: ((token: string | null) => void) | null = null;

export const resolveInteractiveSessionRefresh = (token: string | null) => {
  if (interactiveRefreshResolver) {
    const resolve = interactiveRefreshResolver;
    interactiveRefreshResolver = null;
    interactiveRefreshPromise = null;
    resolve(token);
  }
};

const requestInteractiveSessionRefresh = async (): Promise<string | null> => {
  if (typeof window === 'undefined' || sessionExpiredListeners.size === 0) {
    return null;
  }
  if (!interactiveRefreshPromise) {
    interactiveRefreshPromise = new Promise<string | null>((resolve) => {
      interactiveRefreshResolver = resolve;
    });
    emitSessionExpired();
  }
  return interactiveRefreshPromise;
};

export const resolveApiUrl = (rawPath: string): string => {
  if (!rawPath) return rawPath;
  if (/^https?:\/\//i.test(rawPath)) return rawPath;
  const configuredBase = (
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL || ''
  )
    .trim()
    .replace(/\/+$/, '');
  if (!configuredBase) return rawPath;
  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  return `${configuredBase}${normalizedPath}`;
};

const fetchWithTimeout = async (
  rawUrl: string,
  init: RequestInit = {},
  timeoutMs = 12000
): Promise<Response> => {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(resolveApiUrl(rawUrl), {
      ...init,
      signal: init.signal || controller?.signal,
    });
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
};

const isNetworkOrTimeoutError = (err: unknown): boolean => {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    err.name === 'AbortError' ||
    msg.includes('fetch') ||
    msg.includes('network') ||
    msg.includes('timeout') ||
    msg.includes('aborted')
  );
};

export const getActiveFirebaseIdToken = async (forceRefresh = false): Promise<string | null> => {
  try {
    await auth.authStateReady();
  } catch {
    // Ignore authStateReady failure
  }
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return (await user.getIdToken(forceRefresh)) || null;
  } catch {
    return null;
  }
};

const directGoogleServerTokenRefresh = async (): Promise<string | null> => {
  try {
    await auth.authStateReady();
  } catch {
    // Ignore authStateReady error and check auth.currentUser directly
  }
  const user = auth.currentUser;
  if (!user) return null;

  const exchange = async (forceRefresh: boolean): Promise<string | null> => {
    const idToken = await user.getIdToken(forceRefresh);
    if (!idToken) return null;
    const res = await fetch(resolveApiUrl('/api/auth/google-session'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return typeof data?.token === 'string' && data.token ? data.token : null;
  };

  try {
    let token = await exchange(false);
    if (!token) {
      token = await exchange(true);
    }
    if (token) {
      const existing = getStored<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
      const currentLang = getStored<AppLanguage>(STORAGE_KEYS.LANGUAGE, 'fa');
      const nextSession: AuthSession = existing
        ? {
            ...existing,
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
};

export const refreshServerTokenSafe = async (): Promise<string | null> => {
  if (!serverRefreshPromise) {
    serverRefreshPromise = (async () => {
      if (cloudActionHooks.onRefreshServerToken) {
        const hookToken = await cloudActionHooks.onRefreshServerToken().catch(() => null);
        if (hookToken) return hookToken;
      }
      return directGoogleServerTokenRefresh();
    })().finally(() => {
      serverRefreshPromise = null;
    });
  }
  return serverRefreshPromise;
};

export const validateServerSession = async (): Promise<'valid' | 'expired' | 'offline'> => {
  if (typeof window === 'undefined' || navigator.onLine === false) return 'offline';
  const session = getStored<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
  if (!session) return 'expired';

  if (session.token) {
    try {
      const res = await fetch(resolveApiUrl('/api/auth/session'), {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.ok) return 'valid';
      if (res.status !== 401) return 'offline';
    } catch {
      return 'offline';
    }
  }

  // Missing or rejected Bearer token: attempt silent Firebase/Google token exchange first
  const refreshed = await refreshServerTokenSafe();
  if (refreshed) return 'valid';

  // Non-Google (username/password) session has no valid server token
  return 'expired';
};

export const fetchWithAuthRefresh = async (
  url: string,
  init: RequestInit = {},
  options?: { emitOn401?: boolean; retrySyncOn403?: boolean }
): Promise<{ res: Response; usedToken?: string }> => {
  let token = getStored<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null)?.token;
  if (!token) {
    const refreshed = await refreshServerTokenSafe();
    if (refreshed) token = refreshed;
  }

  const targetUrl = resolveApiUrl(url);

  const doRequest = async (tok?: string, forceFbRefresh = false) => {
    const headers = new Headers(init.headers || {});
    if (tok) {
      headers.set('Authorization', `Bearer ${tok}`);
    }
    const fbToken = await getActiveFirebaseIdToken(forceFbRefresh);
    if (fbToken) {
      headers.set('X-Firebase-Id-Token', fbToken);
    }
    return fetch(targetUrl, { ...init, headers });
  };

  let res = await doRequest(token);
  if (res.status === 401) {
    const refreshed = await refreshServerTokenSafe();
    if (refreshed) {
      token = refreshed;
      res = await doRequest(token, true);
    }
  }
  if (res.status === 401 && options?.emitOn401 !== false) {
    const interactiveToken = await requestInteractiveSessionRefresh();
    if (interactiveToken) {
      token = interactiveToken;
      res = await doRequest(token);
    }
  }
  if (res.status === 403 && options?.retrySyncOn403 && token && !auth.currentUser) {
    const synced = await pushServerSyncBundle(token, { allowInCloudMode: true });
    if (synced) {
      res = await doRequest(token);
    }
  }
  return { res, usedToken: token };
};

let serverSyncTimer: ReturnType<typeof setTimeout> | null = null;

export const pushServerSyncBundle = async (
  explicitToken?: string,
  options?: { allowInCloudMode?: boolean; forceOverwrite?: boolean }
): Promise<boolean> => {
  if (
    typeof window === 'undefined' ||
    (cloudAuthActiveFlag && !options?.allowInCloudMode) ||
    navigator.onLine === false
  ) {
    return false;
  }
  let session = getStored<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
  let token = explicitToken || session?.token;
  if (!token) {
    const refreshed = await refreshServerTokenSafe();
    if (refreshed) {
      token = refreshed;
      session = getStored<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
    }
  }
  if (!token || !session) return false;

  const homes = getHomesForSession(session);
  if (homes.length === 0) return false;

  const allMembers = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);
  const now = new Date().toISOString();
  const localDirtyAt = localStorage.getItem('homeyar_local_dirty_at') || now;

  const bundles = homes.map((home) => {
    const members = allMembers.filter((m) => m.homeId === home.id);
    const dataByCollection: Record<string, any[]> = {};
    SERVER_SYNCED_COLLECTION_KEYS.forEach(([colName, storageKey]) => {
      const items = getStored<any[]>(storageKey, []);
      dataByCollection[colName] = Array.isArray(items)
        ? items.filter((row) => row?.homeId === home.id)
        : [];
    });
    return {
      homeId: home.id,
      home,
      members,
      dataByCollection,
      updatedAt: localDirtyAt,
      forceOverwrite: Boolean(options?.forceOverwrite),
    };
  });

  emitServerSyncStatus({ state: 'syncing', error: undefined });
  try {
    let res = await fetch('/api/sync/homes-bundle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ bundles }),
    });
    if (res.status === 401) {
      const refreshed = await refreshServerTokenSafe();
      if (refreshed) {
        token = refreshed;
        res = await fetch('/api/sync/homes-bundle', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ bundles }),
        });
      }
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    emitServerSyncStatus({
      state: 'synced',
      lastSyncedAt: data?.serverTimestamp || now,
      homesCount: homes.length,
    });
    return true;
  } catch (err: any) {
    emitServerSyncStatus({
      state: 'error',
      error: err?.message || 'خطا در همگام‌سازی بین دستگاه‌ها',
    });
    return false;
  }
};

export const pullServerSyncBundle = async (
  explicitToken?: string,
  options?: { forceEvenIfCloud?: boolean }
): Promise<number> => {
  if (
    typeof window === 'undefined' ||
    (cloudAuthActiveFlag && !options?.forceEvenIfCloud) ||
    navigator.onLine === false
  ) {
    return 0;
  }
  const session = getStored<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
  const token = explicitToken || session?.token;
  if (!token) return 0;

  emitServerSyncStatus({ state: 'syncing', error: undefined });
  try {
    const res = await fetchWithTimeout('/api/sync/homes-bundle', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }, 12000);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    const bundles: Array<{
      homeId: string;
      home: Home;
      members: FamilyMember[];
      dataByCollection: Record<string, any[]>;
      updatedAt?: string;
    }> = Array.isArray(data?.bundles) ? data.bundles : [];

    if (bundles.length === 0) {
      emitServerSyncStatus({
        state: 'synced',
        lastSyncedAt: data?.serverTimestamp || new Date().toISOString(),
        homesCount: 0,
      });
      return 0;
    }

    isMirroringFromServer = true;
    try {
      const syncedHomeIds = new Set(bundles.map((b) => b.homeId));
      const localHomes = getStored<Home[]>(STORAGE_KEYS.HOMES, []);
      const localOnlyHomes = localHomes.filter((h) => h?.id && !syncedHomeIds.has(h.id));
      const mergedHomes = [...bundles.map((b) => b.home), ...localOnlyHomes];
      localStorage.setItem(STORAGE_KEYS.HOMES, JSON.stringify(mergedHomes));

      const localMembers = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);
      const localOnlyMembers = localMembers.filter((m) => m?.homeId && !syncedHomeIds.has(m.homeId));
      const mergedMembers = [...bundles.flatMap((b) => b.members || []), ...localOnlyMembers];
      localStorage.setItem(STORAGE_KEYS.MEMBERS, JSON.stringify(mergedMembers));

      SERVER_SYNCED_COLLECTION_KEYS.forEach(([colName, storageKey]) => {
        const localRows = getStored<any[]>(storageKey, []);
        const localOtherRows = localRows.filter((r) => !r?.homeId || !syncedHomeIds.has(r.homeId));
        const serverRows = bundles.flatMap((b) => {
          const arr = b.dataByCollection?.[colName];
          return Array.isArray(arr) ? arr : [];
        });
        localStorage.setItem(storageKey, JSON.stringify([...serverRows, ...localOtherRows]));
      });

      const currentActive = getStored<string>(STORAGE_KEYS.ACTIVE_HOME_ID, '');
      const visibleAfterMerge = session ? getHomesForSession(session) : mergedHomes;
      if (visibleAfterMerge.length > 0 && !visibleAfterMerge.some((h) => h.id === currentActive)) {
        localStorage.setItem(STORAGE_KEYS.ACTIVE_HOME_ID, JSON.stringify(visibleAfterMerge[0].id));
      }
      deduplicateUntouchedDefaultHomes();
    } finally {
      isMirroringFromServer = false;
      mirrorSnapshotToServiceWorker();
      notifyListeners();
    }

    emitServerSyncStatus({
      state: 'synced',
      lastSyncedAt: data?.serverTimestamp || new Date().toISOString(),
      homesCount: bundles.length,
    });
    return bundles.length;
  } catch (err: any) {
    emitServerSyncStatus({
      state: 'error',
      error: err?.message || 'خطا در دریافت داده‌های همگام',
    });
    return 0;
  }
};

export const scheduleServerSyncPush = (options?: { allowInCloudMode?: boolean }) => {
  if (typeof window === 'undefined' || (cloudAuthActiveFlag && !options?.allowInCloudMode)) return;
  const session = getStored<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
  if (!session?.token) return;
  if (serverSyncTimer) clearTimeout(serverSyncTimer);
  serverSyncTimer = setTimeout(() => {
    void pushServerSyncBundle(undefined, { allowInCloudMode: true });
  }, 600);
};

export function mirrorStorageKeyFromCloud<T>(key: string, value: T): void {
  isMirroringFromCloud = true;
  try {
    const serialized = JSON.stringify(value);
    const existing = localStorage.getItem(key);
    if (existing !== serialized) {
      localStorage.setItem(key, serialized);
      notifyListeners();
    }
  } catch (err) {
    console.warn(`Failed mirroring cloud storage key "${key}":`, err);
  } finally {
    isMirroringFromCloud = false;
  }
}

export function readStoredRaw<T>(key: string, defaultValue: T): T {
  return getStored<T>(key, defaultValue);
}

function getStored<T>(key: string, defaultValue: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (err) {
    console.warn(`Failed reading storage key "${key}":`, err);
    return defaultValue;
  }
}

let isSeedingStorage = false;

function setStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    notifyListeners();
    if (!isSeedingStorage && !isMirroringFromCloud && !isMirroringFromServer) {
      if (key !== STORAGE_KEYS.ACTIVE_HOME_ID && key !== STORAGE_KEYS.NOTIFICATIONS) {
        enqueueStorageChange(key, 'update');
      }
      if (cloudWriteHook) {
        try {
          cloudWriteHook(key, value);
        } catch (err) {
          console.warn('Cloud write hook error:', err);
        }
      }
      if (SERVER_SYNC_MUTATION_KEY_SET.has(key)) {
        try {
          localStorage.setItem('homeyar_local_dirty_at', new Date().toISOString());
        } catch {
          // Ignore quota error
        }
        scheduleServerSyncPush({ allowInCloudMode: true });
      }
    }
  } catch (err) {
    console.error(`Failed setting storage key "${key}":`, err);
  }
}

const LEGACY_DEMO_HOME_IDS = new Set(['home_1', 'home_2']);
const LEGACY_DEMO_ITEM_IDS = new Set([
  'user_1', 'user_2', 'user_3', 'user_4', 'user_1_kordan', 'user_5_kordan',
  'asset_1', 'asset_2', 'asset_3', 'asset_4', 'asset_5', 'asset_6', 'asset_7',
  'maint_1', 'maint_2', 'maint_3', 'maint_4',
  'sched_1', 'sched_2',
  'trx_1', 'trx_2', 'trx_3', 'trx_4', 'trx_5', 'trx_6', 'trx_7',
  'trx_hist_1', 'trx_hist_2', 'trx_hist_3', 'trx_hist_4', 'trx_hist_5', 'trx_hist_6',
  'bgt_1', 'bgt_2',
  'doc_1', 'doc_2', 'doc_3', 'doc_4', 'doc_5', 'doc_6',
  'shop_1', 'shop_2', 'shop_3', 'shop_4', 'shop_5',
  'inv_1', 'inv_2', 'inv_3', 'inv_4',
  'util_1', 'util_2', 'util_3', 'util_4', 'util_5', 'util_6',
  'task_1', 'task_2', 'task_3', 'task_4',
  'rem_1', 'rem_2', 'rem_3', 'rem_4',
  'card_1', 'card_2', 'card_3',
]);

const isLegacyDemoHomeRecord = (h: any): boolean => {
  if (!h || typeof h !== 'object') return false;
  if (LEGACY_DEMO_HOME_IDS.has(h.id)) return true;
  if (h.ownerName === 'مریم احمدی' && (h.name?.includes('نیلوفر') || h.name?.includes('کردان'))) {
    return true;
  }
  return false;
};

const purgeLegacyDemoCacheIfPresent = () => {
  if (localStorage.getItem('homeyar_purged_demo_v2') === 'true') return;

  try {
    const rawHomes = getStored<Home[]>(STORAGE_KEYS.HOMES, []);
    const purgedHomeIds = new Set<string>();
    const cleanHomes = rawHomes.filter((h) => {
      if (isLegacyDemoHomeRecord(h)) {
        purgedHomeIds.add(h.id);
        return false;
      }
      return true;
    });

    if (purgedHomeIds.size > 0 || rawHomes.some((h) => LEGACY_DEMO_HOME_IDS.has(h.id))) {
      purgedHomeIds.forEach((id) => LEGACY_DEMO_HOME_IDS.add(id));
      localStorage.setItem(STORAGE_KEYS.HOMES, JSON.stringify(cleanHomes));

      const activeId = getStored<string>(STORAGE_KEYS.ACTIVE_HOME_ID, '');
      if (purgedHomeIds.has(activeId) || LEGACY_DEMO_HOME_IDS.has(activeId)) {
        localStorage.setItem(STORAGE_KEYS.ACTIVE_HOME_ID, JSON.stringify(cleanHomes[0]?.id || ''));
      }
    }

    const arrayKeys = [
      STORAGE_KEYS.MEMBERS,
      STORAGE_KEYS.ASSETS,
      STORAGE_KEYS.MAINTENANCE,
      STORAGE_KEYS.SCHEDULES,
      STORAGE_KEYS.TRANSACTIONS,
      STORAGE_KEYS.BUDGETS,
      STORAGE_KEYS.DOCUMENTS,
      STORAGE_KEYS.SHOPPING,
      STORAGE_KEYS.INVENTORY,
      STORAGE_KEYS.WAREHOUSES,
      STORAGE_KEYS.UTILITIES,
      STORAGE_KEYS.RECURRING_TEMPLATES,
      STORAGE_KEYS.TASKS,
      STORAGE_KEYS.REMINDERS,
      STORAGE_KEYS.BANK_CARDS,
      STORAGE_KEYS.NOTIFICATIONS,
      STORAGE_KEYS.INVITES,
    ];

    arrayKeys.forEach((key) => {
      const existing = getStored<any[]>(key, []);
      if (existing.length === 0) return;
      const filtered = existing.filter((item) => {
        if (!item || typeof item !== 'object') return false;
        if (LEGACY_DEMO_ITEM_IDS.has(item.id)) return false;
        if (purgedHomeIds.size > 0 && item.homeId && purgedHomeIds.has(item.homeId)) return false;
        return true;
      });
      if (filtered.length !== existing.length) {
        localStorage.setItem(key, JSON.stringify(filtered));
      }
    });

    localStorage.setItem('homeyar_purged_demo_v2', 'true');
  } catch (err) {
    console.warn('Failed purging legacy demo records:', err);
  }
};

// Initialize storage with empty collections (clean raw app with zero demo data)
export const initStorage = () => {
  isSeedingStorage = true;
  try {
    purgeLegacyDemoCacheIfPresent();

    if (!localStorage.getItem(STORAGE_KEYS.HOMES)) {
      setStored(STORAGE_KEYS.HOMES, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.ACTIVE_HOME_ID)) {
      const existingHomes = getStored<Home[]>(STORAGE_KEYS.HOMES, []);
      setStored(STORAGE_KEYS.ACTIVE_HOME_ID, existingHomes[0]?.id || '');
    }
    if (!localStorage.getItem(STORAGE_KEYS.MEMBERS)) {
      setStored(STORAGE_KEYS.MEMBERS, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.ASSETS)) {
      setStored(STORAGE_KEYS.ASSETS, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.MAINTENANCE)) {
      setStored(STORAGE_KEYS.MAINTENANCE, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.SCHEDULES)) {
      setStored(STORAGE_KEYS.SCHEDULES, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.TRANSACTIONS)) {
      setStored(STORAGE_KEYS.TRANSACTIONS, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.BUDGETS)) {
      setStored(STORAGE_KEYS.BUDGETS, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.DOCUMENTS)) {
      setStored(STORAGE_KEYS.DOCUMENTS, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.SHOPPING)) {
      setStored(STORAGE_KEYS.SHOPPING, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.INVENTORY)) {
      setStored(STORAGE_KEYS.INVENTORY, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.WAREHOUSES)) {
      setStored(STORAGE_KEYS.WAREHOUSES, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.UTILITIES)) {
      setStored(STORAGE_KEYS.UTILITIES, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.RECURRING_TEMPLATES)) {
      setStored(STORAGE_KEYS.RECURRING_TEMPLATES, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.TASKS)) {
      setStored(STORAGE_KEYS.TASKS, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.REMINDERS)) {
      setStored(STORAGE_KEYS.REMINDERS, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.INSTALLMENTS)) {
      setStored(STORAGE_KEYS.INSTALLMENTS, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.VEHICLES)) {
      setStored(STORAGE_KEYS.VEHICLES, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.VEHICLE_LOGS)) {
      setStored(STORAGE_KEYS.VEHICLE_LOGS, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.BANK_CARDS)) {
      setStored(STORAGE_KEYS.BANK_CARDS, []);
    }
    if (!localStorage.getItem(STORAGE_KEYS.BANK_NAMES)) {
      setStored(STORAGE_KEYS.BANK_NAMES, DEFAULT_BANK_NAMES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.TASK_CATEGORIES)) {
      setStored(STORAGE_KEYS.TASK_CATEGORIES, DEFAULT_TASK_CATEGORIES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.ROOMS)) {
      setStored(STORAGE_KEYS.ROOMS, DEFAULT_ROOMS);
    }
    if (!localStorage.getItem(STORAGE_KEYS.SERVICE_TYPES)) {
      setStored(STORAGE_KEYS.SERVICE_TYPES, DEFAULT_SERVICE_TYPES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS)) {
      setStored(STORAGE_KEYS.NOTIFICATIONS, []);
    }

    // Deduplicate identical untouched auto-default homes so a user never sees 2 properties by default
    deduplicateUntouchedDefaultHomes();
  } finally {
    isSeedingStorage = false;
    mirrorSnapshotToServiceWorker();
  }
};

export const resetAllDemoData = () => {
  isSeedingStorage = true;
  let createdHome: Home | null = null;
  let createdOwner: FamilyMember | null = null;
  try {
    const currentSession = getAuthSession();
    const cleanHomeId = `home_${Date.now()}`;
    const lang = getAppLanguage();

    const cleanHome: Home = {
      id: cleanHomeId,
      name: lang === 'en' ? 'My Home' : 'خانه من',
      type: 'apartment',
      address: '',
      city: '',
      areaSqm: 0,
      postalCode: '',
      ownerId: currentSession?.userId || `owner_${Date.now()}`,
      ownerName: currentSession?.name || (lang === 'en' ? 'Home Owner' : 'مدیر خانه'),
      userRole: 'owner',
      image: defaultHeroHomeImg,
      createdAt: getTodayPersian().str,
    };
    createdHome = cleanHome;

    const ownerMember: FamilyMember | null = currentSession
      ? {
          id: `member_${Date.now()}`,
          homeId: cleanHomeId,
          name: currentSession.name,
          relation: lang === 'en' ? 'Home Owner' : 'مالک و مدیر خانه',
          role: 'owner',
          email: currentSession.identifier?.includes('@') ? currentSession.identifier : '',
          phone: '',
          avatar: '👩‍💼',
          joinedDate: getTodayPersian().str,
          isCurrentUser: true,
        }
      : null;
    createdOwner = ownerMember;

    // Remove per-chat / popup caches
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (
        k &&
        (k.startsWith('homeyar_assistant_chat_') || k.startsWith('homeyar_popup_seen_'))
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));

    localStorage.setItem(STORAGE_KEYS.WIPED_FLAG, 'true');
    localStorage.setItem('homeyar_purged_demo_v2', 'true');
    setStored(STORAGE_KEYS.HOMES, [cleanHome]);
    setStored(STORAGE_KEYS.ACTIVE_HOME_ID, cleanHomeId);
    setStored(STORAGE_KEYS.MEMBERS, ownerMember ? [ownerMember] : []);
    setStored(STORAGE_KEYS.ASSETS, []);
    setStored(STORAGE_KEYS.MAINTENANCE, []);
    setStored(STORAGE_KEYS.SCHEDULES, []);
    setStored(STORAGE_KEYS.TRANSACTIONS, []);
    setStored(STORAGE_KEYS.BUDGETS, []);
    setStored(STORAGE_KEYS.DOCUMENTS, []);
    setStored(STORAGE_KEYS.SHOPPING, []);
    setStored(STORAGE_KEYS.INVENTORY, []);
    setStored(STORAGE_KEYS.UTILITIES, []);
    setStored(STORAGE_KEYS.RECURRING_TEMPLATES, []);
    setStored(STORAGE_KEYS.TASKS, []);
    setStored(STORAGE_KEYS.REMINDERS, []);
    setStored(STORAGE_KEYS.CALENDAR_NOTES, []);
    setStored(STORAGE_KEYS.INSTALLMENTS, []);
    setStored(STORAGE_KEYS.VEHICLES, []);
    setStored(STORAGE_KEYS.VEHICLE_LOGS, []);
    setStored(STORAGE_KEYS.NOTIFICATIONS, []);
    setStored(STORAGE_KEYS.BANK_CARDS, []);
    setStored(STORAGE_KEYS.INVITES, []);
    setStored(STORAGE_KEYS.WAREHOUSES, []);
    setStored(STORAGE_KEYS.CATEGORY_COLORS, {});
    setStored(STORAGE_KEYS.BANK_NAMES, DEFAULT_BANK_NAMES);
    setStored(STORAGE_KEYS.TASK_CATEGORIES, DEFAULT_TASK_CATEGORIES);
    setStored(STORAGE_KEYS.ROOMS, DEFAULT_ROOMS);
    setStored(STORAGE_KEYS.SERVICE_TYPES, DEFAULT_SERVICE_TYPES);
  } finally {
    isSeedingStorage = false;
    mirrorSnapshotToServiceWorker();
    notifyListeners();
  }

  if (createdHome) {
    void cloudActionHooks.onResetCloudData?.(createdHome, createdOwner);
  }
};

/* --- HOMES --- */
export const getHomes = (): Home[] => getStored<Home[]>(STORAGE_KEYS.HOMES, []);
export const getActiveHomeId = (): string =>
  getStored<string>(STORAGE_KEYS.ACTIVE_HOME_ID, '');
export const setActiveHomeId = (homeId: string) => {
  setStored(STORAGE_KEYS.ACTIVE_HOME_ID, homeId);
};

export const isUntouchedDefaultHome = (h: Home): boolean => {
  const n = (h.name || '').trim();
  const isDefaultTitle = n === 'خانه من' || n === 'My Home';
  return (
    isDefaultTitle &&
    !(h.address || '').trim() &&
    !(h.city || '').trim() &&
    (!h.areaSqm || h.areaSqm === 0) &&
    !(h.notes || '').trim()
  );
};

export const homeHasAnySubRecords = (homeId: string): boolean => {
  const dataKeys = [
    STORAGE_KEYS.ASSETS,
    STORAGE_KEYS.MAINTENANCE,
    STORAGE_KEYS.SCHEDULES,
    STORAGE_KEYS.TRANSACTIONS,
    STORAGE_KEYS.BUDGETS,
    STORAGE_KEYS.DOCUMENTS,
    STORAGE_KEYS.SHOPPING,
    STORAGE_KEYS.INVENTORY,
    STORAGE_KEYS.WAREHOUSES,
    STORAGE_KEYS.UTILITIES,
    STORAGE_KEYS.RECURRING_TEMPLATES,
    STORAGE_KEYS.TASKS,
    STORAGE_KEYS.REMINDERS,
    STORAGE_KEYS.CALENDAR_NOTES,
    STORAGE_KEYS.INSTALLMENTS,
    STORAGE_KEYS.VEHICLES,
    STORAGE_KEYS.VEHICLE_LOGS,
    STORAGE_KEYS.BANK_CARDS,
  ];
  return dataKeys.some((k) => {
    const arr = getStored<any[]>(k, []);
    return Array.isArray(arr) && arr.some((row) => row?.homeId === homeId);
  });
};

export const deduplicateUntouchedDefaultHomes = () => {
  const allHomes = getHomes();
  if (allHomes.length <= 1) return;

  const groupedByOwner = new Map<string, Home[]>();
  allHomes.forEach((h) => {
    const key = h.ownerId || '__no_owner__';
    const list = groupedByOwner.get(key) || [];
    list.push(h);
    groupedByOwner.set(key, list);
  });

  const idsToRemove = new Set<string>();
  const activeId = getActiveHomeId();

  groupedByOwner.forEach((group) => {
    if (group.length <= 1) return;
    const untouchedEmpty = group.filter(
      (h) => isUntouchedDefaultHome(h) && !homeHasAnySubRecords(h.id)
    );
    if (untouchedEmpty.length === 0) return;

    // If user already has customized/populated homes in this owner group, drop all redundant empty defaults;
    // otherwise keep only 1 untouched default home (preferring the active one).
    const hasCustomOrPopulated = group.some((h) => !untouchedEmpty.some((u) => u.id === h.id));
    if (hasCustomOrPopulated) {
      untouchedEmpty.forEach((u) => idsToRemove.add(u.id));
    } else {
      const keep = untouchedEmpty.find((u) => u.id === activeId) || untouchedEmpty[0];
      untouchedEmpty.forEach((u) => {
        if (u.id !== keep.id) idsToRemove.add(u.id);
      });
    }
  });

  if (idsToRemove.size === 0) return;

  const nextHomes = allHomes.filter((h) => !idsToRemove.has(h.id));
  localStorage.setItem(STORAGE_KEYS.HOMES, JSON.stringify(nextHomes));

  const members = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);
  const nextMembers = members.filter((m) => !idsToRemove.has(m.homeId));
  if (nextMembers.length !== members.length) {
    localStorage.setItem(STORAGE_KEYS.MEMBERS, JSON.stringify(nextMembers));
  }

  if (idsToRemove.has(activeId)) {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_HOME_ID, JSON.stringify(nextHomes[0]?.id || ''));
  }
};

export const getHomesForSession = (session?: AuthSession | null): Home[] => {
  if (!session) return [];
  const allHomes = getHomes();
  const allMembers = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);
  const users = getRegisteredUsers();
  const sessionUser = users.find((u) => u.id === session.userId);
  const normId = (session.identifier || '').trim().toLowerCase();
  const normUsername = normalizeEnglishUsername(session.username || sessionUser?.username || '');
  const normEmail = (sessionUser?.email || (normId.includes('@') ? normId : '')).trim().toLowerCase();
  const normPhone = (sessionUser?.phone || '').trim().toLowerCase();

  return allHomes.filter((h) => {
    if (
      h.ownerId === session.userId ||
      (normId && normalizeAuthIdentifier(h.ownerId) === normId) ||
      (normUsername && normalizeEnglishUsername(h.ownerId) === normUsername)
    ) {
      return true;
    }
    const cloudMemberUids = (h as Home & { memberUids?: string[] }).memberUids;
    if (Array.isArray(cloudMemberUids) && cloudMemberUids.includes(session.userId)) {
      return true;
    }
    return allMembers.some((m) => {
      if (m.homeId !== h.id) return false;
      const mExt = m as FamilyMember & { uid?: string; userId?: string; username?: string };
      if (mExt.uid === session.userId || mExt.userId === session.userId) return true;
      const mUsername = normalizeEnglishUsername(mExt.username || '');
      if (mUsername && ((normUsername && mUsername === normUsername) || (normId && mUsername === normId))) {
        return true;
      }
      if (normEmail && m.email && m.email.trim().toLowerCase() === normEmail) return true;
      if (normPhone && m.phone && normalizeAuthIdentifier(m.phone) === normPhone) return true;
      return false;
    });
  });
};

export const ensureCleanHomeForUser = (payload: {
  ownerId: string;
  ownerName: string;
  username?: string;
  language?: AppLanguage;
  email?: string;
  phone?: string;
  forceCreateNew?: boolean;
}): Home => {
  const allHomes = getHomes();
  const ownedOrJoined = allHomes.filter(
    (h) =>
      h.ownerId === payload.ownerId ||
      (h as Home & { memberUids?: string[] }).memberUids?.includes(payload.ownerId)
  );
  if (!payload.forceCreateNew && ownedOrJoined.length > 0) {
    const active = ownedOrJoined.find((h) => h.id === getActiveHomeId()) || ownedOrJoined[0];
    if (!getActiveHomeId() || getActiveHomeId() !== active.id) {
      setActiveHomeId(active.id);
    }
    return active;
  }
  // Never spawn a second untouched default home if this user already has an untouched empty default home
  const existingDefault = ownedOrJoined.find(
    (h) => isUntouchedDefaultHome(h) && !homeHasAnySubRecords(h.id)
  );
  if (existingDefault) {
    setActiveHomeId(existingDefault.id);
    return existingDefault;
  }

  const isEn = payload.language === 'en';
  const cleanHome: Home = {
    id: `home_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name: isEn ? 'My Home' : 'خانه من',
    type: 'apartment',
    address: '',
    city: '',
    areaSqm: 0,
    postalCode: '',
    ownerId: payload.ownerId,
    ownerName: payload.ownerName,
    userRole: 'owner',
    image: defaultHeroHomeImg,
    createdAt: getTodayPersian().str,
  };
  setStored(STORAGE_KEYS.HOMES, [cleanHome, ...allHomes]);
  setActiveHomeId(cleanHome.id);

  const members = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);
  const normName = payload.ownerName.replace(/\s+/g, ' ').trim().toLowerCase();
  const alreadyMember = members.some(
    (m) =>
      m.homeId === cleanHome.id &&
      m.name.replace(/\s+/g, ' ').trim().toLowerCase() === normName
  );
  if (!alreadyMember) {
    const memberPayload = {
      homeId: cleanHome.id,
      userId: payload.ownerId,
      uid: payload.ownerId,
      ...(payload.username ? { username: payload.username } : {}),
      name: payload.ownerName,
      relation: isEn ? 'Home Owner' : 'مالک و مدیر خانه',
      role: 'owner' as UserRole,
      email: payload.email || '',
      phone: payload.phone || '',
      avatar: '👩‍💼',
      joinedDate: getTodayPersian().str,
      isCurrentUser: true,
    };
    addFamilyMember(memberPayload as Omit<FamilyMember, 'id'>);
  }

  return cleanHome;
};
export const getActiveHome = (): Home | undefined => {
  const session = getAuthSession();
  const homes = session ? getHomesForSession(session) : getHomes();
  const activeId = getActiveHomeId();
  return homes.find((h) => h.id === activeId) || homes[0];
};

export const createHome = (homeData: Omit<Home, 'id' | 'createdAt'>): Home => {
  const homes = getHomes();
  const newHome: Home = {
    ...homeData,
    id: `home_${Date.now()}`,
    createdAt: new Date().toLocaleDateString('fa-IR'),
  };
  setStored(STORAGE_KEYS.HOMES, [newHome, ...homes]);
  setActiveHomeId(newHome.id);
  return newHome;
};

export const updateHome = (updated: Home) => {
  const homes = getHomes().map((h) => (h.id === updated.id ? updated : h));
  setStored(STORAGE_KEYS.HOMES, homes);
};

export const deleteHome = (homeId: string) => {
  const homes = getHomes().filter((h) => h.id !== homeId);
  setStored(STORAGE_KEYS.HOMES, homes);
  if (getActiveHomeId() === homeId && homes.length > 0) {
    setActiveHomeId(homes[0].id);
  }
};

/* --- ASSETS --- */
export const getAssetsByHome = (homeId: string): Asset[] => {
  const all = getStored<Asset[]>(STORAGE_KEYS.ASSETS, INITIAL_ASSETS);
  return all.filter((a) => a.homeId === homeId);
};

export const ensureMaintenanceIssueForAsset = (asset: Asset): MaintenanceIssue | null => {
  if (asset.status !== 'in_repair') return null;
  const all = getStored<MaintenanceIssue[]>(STORAGE_KEYS.MAINTENANCE, INITIAL_MAINTENANCE_ISSUES);
  const hasOpen = all.some(
    (m) =>
      m.homeId === asset.homeId &&
      m.assetId === asset.id &&
      m.status !== 'completed' &&
      m.status !== 'cancelled'
  );
  if (hasOpen) return null;

  const newIssue: MaintenanceIssue = {
    id: `maint_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    homeId: asset.homeId,
    assetId: asset.id,
    assetName: asset.name,
    title: `نیاز به سرویس یا تعمیر: ${asset.name}`,
    description:
      asset.notes?.trim() ||
      `این دستگاه در بخش لوازم و دارایی‌ها در وضعیت «در دست تعمیر / نیازمند سرویس» ثبت شده است.`,
    priority: 'high',
    status: 'reported',
    reportedDate: getTodayPersian().str,
  };
  setStored(STORAGE_KEYS.MAINTENANCE, [newIssue, ...all]);
  return newIssue;
};

export const addAsset = (asset: Omit<Asset, 'id'>): { asset: Asset; createdIssue: MaintenanceIssue | null } => {
  const all = getStored<Asset[]>(STORAGE_KEYS.ASSETS, INITIAL_ASSETS);
  const newAsset: Asset = { ...asset, id: `asset_${Date.now()}` };
  setStored(STORAGE_KEYS.ASSETS, [newAsset, ...all]);
  const createdIssue = ensureMaintenanceIssueForAsset(newAsset);
  return { asset: newAsset, createdIssue };
};

export const updateAsset = (updated: Asset): { createdIssue: MaintenanceIssue | null } => {
  const all = getStored<Asset[]>(STORAGE_KEYS.ASSETS, INITIAL_ASSETS).map((a) =>
    a.id === updated.id ? updated : a
  );
  setStored(STORAGE_KEYS.ASSETS, all);
  const createdIssue = ensureMaintenanceIssueForAsset(updated);
  return { createdIssue };
};

export const deleteAsset = (assetId: string) => {
  const all = getStored<Asset[]>(STORAGE_KEYS.ASSETS, INITIAL_ASSETS).filter((a) => a.id !== assetId);
  setStored(STORAGE_KEYS.ASSETS, all);
};

/* --- MAINTENANCE --- */
export const getMaintenanceByHome = (homeId: string): MaintenanceIssue[] => {
  const all = getStored<MaintenanceIssue[]>(STORAGE_KEYS.MAINTENANCE, INITIAL_MAINTENANCE_ISSUES);
  return all.filter((m) => m.homeId === homeId);
};

export const addMaintenanceIssue = (issue: Omit<MaintenanceIssue, 'id'>): MaintenanceIssue => {
  const all = getStored<MaintenanceIssue[]>(STORAGE_KEYS.MAINTENANCE, INITIAL_MAINTENANCE_ISSUES);
  const newIssue: MaintenanceIssue = { ...issue, id: `maint_${Date.now()}` };
  setStored(STORAGE_KEYS.MAINTENANCE, [newIssue, ...all]);
  return newIssue;
};

export const updateMaintenanceIssue = (updated: MaintenanceIssue) => {
  const all = getStored<MaintenanceIssue[]>(STORAGE_KEYS.MAINTENANCE, INITIAL_MAINTENANCE_ISSUES).map(
    (m) => (m.id === updated.id ? updated : m)
  );
  setStored(STORAGE_KEYS.MAINTENANCE, all);
};

export const deleteMaintenanceIssue = (id: string) => {
  const all = getStored<MaintenanceIssue[]>(STORAGE_KEYS.MAINTENANCE, INITIAL_MAINTENANCE_ISSUES).filter(
    (m) => m.id !== id
  );
  setStored(STORAGE_KEYS.MAINTENANCE, all);
};

export const getSchedulesByHome = (homeId: string): PeriodicMaintenanceSchedule[] => {
  const all = getStored<PeriodicMaintenanceSchedule[]>(
    STORAGE_KEYS.SCHEDULES,
    INITIAL_MAINTENANCE_SCHEDULES
  );
  return all.filter((s) => s.homeId === homeId);
};

export const addMaintenanceSchedule = (schedule: Omit<PeriodicMaintenanceSchedule, 'id'>) => {
  const all = getStored<PeriodicMaintenanceSchedule[]>(
    STORAGE_KEYS.SCHEDULES,
    INITIAL_MAINTENANCE_SCHEDULES
  );
  const newSchedule = { ...schedule, id: `sched_${Date.now()}` };
  setStored(STORAGE_KEYS.SCHEDULES, [newSchedule, ...all]);
};

/* --- FINANCE --- */
export const getTransactionsByHome = (homeId: string): FinancialTransaction[] => {
  const all = getStored<FinancialTransaction[]>(
    STORAGE_KEYS.TRANSACTIONS,
    INITIAL_FINANCIAL_TRANSACTIONS
  );
  return all.filter((t) => t.homeId === homeId);
};

export const addTransaction = (t: Omit<FinancialTransaction, 'id'>): FinancialTransaction => {
  const all = getStored<FinancialTransaction[]>(
    STORAGE_KEYS.TRANSACTIONS,
    INITIAL_FINANCIAL_TRANSACTIONS
  );
  const newTrx: FinancialTransaction = { ...t, id: `trx_${Date.now()}` };
  setStored(STORAGE_KEYS.TRANSACTIONS, [newTrx, ...all]);
  return newTrx;
};

export const updateTransaction = (updated: FinancialTransaction) => {
  const all = getStored<FinancialTransaction[]>(
    STORAGE_KEYS.TRANSACTIONS,
    INITIAL_FINANCIAL_TRANSACTIONS
  ).map((t) => (t.id === updated.id ? updated : t));
  setStored(STORAGE_KEYS.TRANSACTIONS, all);
};

export const deleteTransaction = (id: string) => {
  const all = getStored<FinancialTransaction[]>(
    STORAGE_KEYS.TRANSACTIONS,
    INITIAL_FINANCIAL_TRANSACTIONS
  );
  setStored(
    STORAGE_KEYS.TRANSACTIONS,
    all.filter((t) => t.id !== id)
  );
};

export const getBudgetByHome = (homeId: string): MonthlyBudget | undefined => {
  const all = getStored<MonthlyBudget[]>(STORAGE_KEYS.BUDGETS, INITIAL_MONTHLY_BUDGETS);
  return all.find((b) => b.homeId === homeId);
};

export const updateBudget = (budget: MonthlyBudget) => {
  const all = getStored<MonthlyBudget[]>(STORAGE_KEYS.BUDGETS, INITIAL_MONTHLY_BUDGETS);
  const exists = all.some((b) => b.id === budget.id || b.homeId === budget.homeId);
  const next = exists
    ? all.map((b) => (b.id === budget.id || b.homeId === budget.homeId ? { ...budget, id: b.id } : b))
    : [budget, ...all];
  setStored(STORAGE_KEYS.BUDGETS, next);
};

/* --- DOCUMENTS --- */
export const getDocumentsByHome = (homeId: string): DocumentItem[] => {
  const all = getStored<DocumentItem[]>(STORAGE_KEYS.DOCUMENTS, INITIAL_DOCUMENTS);
  return all.filter((d) => d.homeId === homeId);
};

export const addDocument = (doc: Omit<DocumentItem, 'id'>): DocumentItem => {
  const all = getStored<DocumentItem[]>(STORAGE_KEYS.DOCUMENTS, INITIAL_DOCUMENTS);
  const newDoc: DocumentItem = { ...doc, id: `doc_${Date.now()}` };
  setStored(STORAGE_KEYS.DOCUMENTS, [newDoc, ...all]);
  return newDoc;
};

export const deleteDocument = (id: string) => {
  const all = getStored<DocumentItem[]>(STORAGE_KEYS.DOCUMENTS, INITIAL_DOCUMENTS).filter(
    (d) => d.id !== id
  );
  setStored(STORAGE_KEYS.DOCUMENTS, all);
};

/* --- FAMILY --- */
export const getMembersByHome = (homeId: string): FamilyMember[] => {
  const all = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, INITIAL_FAMILY_MEMBERS);
  return all.filter((m) => m.homeId === homeId);
};

export const addFamilyMember = (member: Omit<FamilyMember, 'id'>): FamilyMember => {
  const all = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, INITIAL_FAMILY_MEMBERS);
  const newMember: FamilyMember = { ...member, id: `member_${Date.now()}` };
  setStored(STORAGE_KEYS.MEMBERS, [...all, newMember]);
  return newMember;
};

export const updateFamilyMember = (updated: FamilyMember) => {
  const existingList = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, INITIAL_FAMILY_MEMBERS);
  const previous = existingList.find((m) => m.id === updated.id);
  const all = existingList.map((m) => (m.id === updated.id ? updated : m));
  setStored(STORAGE_KEYS.MEMBERS, all);

  // Sync active AuthSession & UserAccount if the current user's member profile was edited
  const session = getAuthSession();
  if (session && previous) {
    const matchesByName =
      previous.name.trim().toLowerCase() === session.name.trim().toLowerCase();
    const matchesByCurrent = Boolean(previous.isCurrentUser || updated.isCurrentUser);
    if (matchesByName || matchesByCurrent) {
      const nextName = updated.name.trim() || session.name.trim();
      const nextEmail = updated.email?.trim().toLowerCase();
      if (nextName !== session.name.trim()) {
        setStored(STORAGE_KEYS.AUTH_SESSION, {
          ...session,
          name: nextName,
        });
      }
      const users = getStored<UserAccount[]>(STORAGE_KEYS.USERS, []);
      if (users.some((u) => u.id === session.userId || u.username === session.username)) {
        setStored(
          STORAGE_KEYS.USERS,
          users.map((u) =>
            u.id === session.userId || (session.username && u.username === session.username)
              ? {
                  ...u,
                  name: nextName,
                  email: nextEmail && isValidEmailAddress(nextEmail) ? nextEmail : u.email,
                }
              : u
          )
        );
      }
    }
  }
};

export const deleteFamilyMember = (id: string) => {
  const all = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, INITIAL_FAMILY_MEMBERS).filter(
    (m) => m.id !== id
  );
  setStored(STORAGE_KEYS.MEMBERS, all);
};

/* --- SHOPPING & INVENTORY --- */
export const getShoppingItemsByHome = (homeId: string): ShoppingItem[] => {
  const all = getStored<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, INITIAL_SHOPPING_ITEMS);
  return all.filter((s) => s.homeId === homeId);
};

export const addShoppingItem = (
  item: Omit<ShoppingItem, 'id'>,
  options?: { suppressNotification?: boolean }
): ShoppingItem => {
  const all = getStored<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, INITIAL_SHOPPING_ITEMS);
  const newItem: ShoppingItem = {
    ...item,
    createdAt: item.createdAt || getTodayPersian().str,
    id: `shop_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
  };
  setStored(STORAGE_KEYS.SHOPPING, [newItem, ...all]);

  if (!options?.suppressNotification && (newItem.assignedMemberId || newItem.assignedMemberName)) {
    const targetName = newItem.assignedMemberName || 'همه اعضای خانواده';
    const targetId = newItem.assignedMemberId || (targetName.includes('همه') ? 'all' : undefined);
    addNotification({
      homeId: newItem.homeId,
      title: `خرید جدید برای ${targetName}`,
      message: `کالای «${newItem.title}» (${newItem.quantity} ${newItem.unit}) به لیست خرید ${targetName} اضافه شد.`,
      targetMemberId: targetId,
      targetMemberName: targetName,
      targetModule: 'shopping',
      targetItemId: newItem.id,
      type: 'shopping_list',
    });
  }

  return newItem;
};

export const addShoppingItemsBatch = (
  homeId: string,
  listGroup: string,
  items: Array<Omit<ShoppingItem, 'id' | 'homeId'>>,
  options?: { suppressNotification?: boolean }
): ShoppingItem[] => {
  if (!items.length) return [];
  const all = getStored<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, INITIAL_SHOPPING_ITEMS);
  const ts = Date.now();
  const groupName = listGroup.trim() || undefined;
  const created = items.map((item, idx) => ({
    ...item,
    homeId,
    listGroup: groupName,
    createdAt: item.createdAt || getTodayPersian().str,
    id: `shop_${ts}_${idx}`,
  }));
  setStored(STORAGE_KEYS.SHOPPING, [...created, ...all]);

  if (!options?.suppressNotification) {
    const firstAssigned = created.find((c) => c.assignedMemberId || c.assignedMemberName);
    if (firstAssigned) {
      const targetName = firstAssigned.assignedMemberName || 'همه اعضای خانواده';
      const targetId =
        firstAssigned.assignedMemberId || (targetName.includes('همه') ? 'all' : undefined);
      const previewTitles = created
        .slice(0, 3)
        .map((i) => `${i.title} (${i.quantity} ${i.unit})`)
        .join('، ');
      const extra = created.length > 3 ? ` و ${created.length - 3} قلم دیگر` : '';
      addNotification({
        homeId,
        title: `لیست خرید جدید برای ${targetName}`,
        message: `${groupName || 'لیست خرید'}: ${previewTitles}${extra}`,
        targetMemberId: targetId,
        targetMemberName: targetName,
        targetModule: 'shopping',
        targetItemId: firstAssigned.id,
        type: 'shopping_list',
      });
    }
  }

  return created;
};

export const updateShoppingItem = (updated: ShoppingItem) => {
  const all = getStored<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, INITIAL_SHOPPING_ITEMS).map((item) =>
    item.id === updated.id ? updated : item
  );
  setStored(STORAGE_KEYS.SHOPPING, all);
};

export const reassignShoppingRecipient = (
  homeId: string,
  itemIds: string[],
  recipient: { memberId?: string; memberName?: string }
) => {
  if (!itemIds.length) return;
  const idSet = new Set(itemIds);
  const affectedTitles = new Set<string>();
  const affectedRawTitles: string[] = [];

  const shopAll = getStored<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, INITIAL_SHOPPING_ITEMS).map(
    (item) => {
      if (item.homeId === homeId && idSet.has(item.id)) {
        affectedTitles.add(item.title.trim().toLowerCase());
        affectedRawTitles.push(item.title.trim());
        return {
          ...item,
          assignedMemberId: recipient.memberId || undefined,
          assignedMemberName: recipient.memberName || undefined,
        };
      }
      return item;
    }
  );
  setStored(STORAGE_KEYS.SHOPPING, shopAll);

  if (affectedTitles.size > 0) {
    const invAll = getStored<InventoryItem[]>(STORAGE_KEYS.INVENTORY, INITIAL_INVENTORY_ITEMS);
    let invChanged = false;
    const nextInv = invAll.map((inv) => {
      if (
        inv.homeId === homeId &&
        affectedTitles.has(inv.title.trim().toLowerCase())
      ) {
        invChanged = true;
        return {
          ...inv,
          buyerMemberId: recipient.memberId || undefined,
          buyerMemberName: recipient.memberName || undefined,
        };
      }
      return inv;
    });
    if (invChanged) {
      setStored(STORAGE_KEYS.INVENTORY, nextInv);
    }

    if (recipient.memberId || recipient.memberName) {
      const targetName = recipient.memberName || 'همه اعضای خانواده';
      const preview = affectedRawTitles.slice(0, 3).join('، ');
      const extra = affectedRawTitles.length > 3 ? ` و ${affectedRawTitles.length - 3} قلم دیگر` : '';
      addNotification({
        homeId,
        title: `ارجاع خرید جدید به ${targetName}`,
        message: `مسئولیت خرید «${preview}${extra}» به ${targetName} سپرده شد.`,
        targetMemberId: recipient.memberId || (targetName.includes('همه') ? 'all' : undefined),
        targetMemberName: targetName,
        targetModule: 'shopping',
        targetItemId: itemIds[0],
        type: 'shopping_list',
      });
    }
  }
};

export const purchaseShoppingItem = (
  id: string,
  actualPrice: number,
  addToInventory: boolean = true,
  inventoryMeta?: {
    minThreshold?: number;
    location?: string;
    warehouseId?: string;
    quantity?: number;
    unit?: string;
  }
) => {
  let targetItem: ShoppingItem | undefined;
  const todayStr = getTodayPersian().str;

  const all = getStored<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, INITIAL_SHOPPING_ITEMS).map((item) => {
    if (item.id === id) {
      const updatedItem: ShoppingItem = {
        ...item,
        isPurchased: true,
        purchasedAt: todayStr,
        actualPrice: Math.max(0, actualPrice),
        estimatedPrice: Math.max(0, actualPrice),
        quantity: inventoryMeta?.quantity ?? item.quantity,
        unit: inventoryMeta?.unit ?? item.unit,
      };
      targetItem = updatedItem;
      return updatedItem;
    }
    return item;
  });
  setStored(STORAGE_KEYS.SHOPPING, all);

  if (targetItem) {
    const finalCost = Math.max(
      0,
      Math.round(actualPrice > 0 ? actualPrice : targetItem.estimatedPrice || 0)
    );
    if (finalCost > 0) {
      const catMap: Record<ShoppingItem['category'], FinancialTransaction['category']> = {
        supermarket: 'groceries',
        produce: 'groceries',
        cleaning_supplies: 'household_goods',
        home_decor: 'household_goods',
        tools_repairs: 'maintenance',
        other: 'other',
      };
      const trxAll = getStored<FinancialTransaction[]>(
        STORAGE_KEYS.TRANSACTIONS,
        INITIAL_FINANCIAL_TRANSACTIONS
      );
      const qtyUsed = inventoryMeta?.quantity ?? targetItem.quantity;
      const unitUsed = inventoryMeta?.unit ?? targetItem.unit;
      const newTrx: FinancialTransaction = {
        id: `trx_shop_${Date.now()}`,
        homeId: targetItem.homeId,
        type: 'expense',
        category: catMap[targetItem.category] || 'groceries',
        title: `خرید: ${targetItem.title}`,
        amount: finalCost,
        date: todayStr,
        paidByMemberId: targetItem.assignedMemberId,
        paidByMemberName: targetItem.assignedMemberName,
        paymentMethod: 'card',
        notes: `ثبت خودکار از بخش خرید خانه (${qtyUsed} ${unitUsed})`,
      };
      setStored(STORAGE_KEYS.TRANSACTIONS, [newTrx, ...trxAll]);
    }
  }

  if (targetItem && addToInventory) {
    const qtyToAdd = inventoryMeta?.quantity ?? targetItem.quantity;
    const unitToUse = inventoryMeta?.unit ?? targetItem.unit;
    const minThresh = inventoryMeta?.minThreshold ?? Math.max(1, Math.floor(qtyToAdd / 2) || 1);
    const warehouses = getWarehousesByHome(targetItem.homeId);
    const matchedWarehouse = inventoryMeta?.warehouseId
      ? warehouses.find((w) => w.id === inventoryMeta.warehouseId)
      : warehouses[0];
    const locationToUse =
      inventoryMeta?.location?.trim() || matchedWarehouse?.name || 'انبارک خانه';
    const warehouseIdToUse = matchedWarehouse?.id;

    const invAll = getStored<InventoryItem[]>(STORAGE_KEYS.INVENTORY, INITIAL_INVENTORY_ITEMS);
    const existingIdx = invAll.findIndex(
      (inv) =>
        inv.homeId === targetItem!.homeId &&
        inv.title.trim().toLowerCase() === targetItem!.title.trim().toLowerCase() &&
        (!warehouseIdToUse || !inv.warehouseId || inv.warehouseId === warehouseIdToUse)
    );

    if (existingIdx >= 0) {
      const existing = invAll[existingIdx];
      const nextQty = existing.quantity + qtyToAdd;
      const nextThresh = inventoryMeta?.minThreshold ?? existing.minThreshold;
      invAll[existingIdx] = {
        ...existing,
        warehouseId: warehouseIdToUse || existing.warehouseId,
        quantity: nextQty,
        minThreshold: nextThresh,
        unit: unitToUse || existing.unit,
        location: locationToUse || existing.location,
        isLowStock: nextQty <= nextThresh,
        buyerMemberId: targetItem.assignedMemberId || existing.buyerMemberId,
        buyerMemberName: targetItem.assignedMemberName || existing.buyerMemberName,
      };
      setStored(STORAGE_KEYS.INVENTORY, invAll);
    } else {
      const catLabels: Record<string, string> = {
        supermarket: 'مواد غذایی و خواربار',
        produce: 'میوه و سبزیجات',
        cleaning_supplies: 'شوینده و بهداشتی',
        tools_repairs: 'ابزار و ملزومات فنی',
        home_decor: 'لوازم و دکور خانه',
        other: 'سایر اقلام',
      };
      const newInv: InventoryItem = {
        id: `inv_${Date.now()}`,
        homeId: targetItem.homeId,
        warehouseId: warehouseIdToUse,
        title: targetItem.title,
        category: catLabels[targetItem.category] || 'سایر اقلام',
        quantity: qtyToAdd,
        minThreshold: minThresh,
        unit: unitToUse,
        location: locationToUse,
        isLowStock: qtyToAdd <= minThresh,
        buyerMemberId: targetItem.assignedMemberId,
        buyerMemberName: targetItem.assignedMemberName,
      };
      setStored(STORAGE_KEYS.INVENTORY, [newInv, ...invAll]);
    }
  }
};

export const toggleShoppingPurchased = (id: string) => {
  const all = getStored<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, INITIAL_SHOPPING_ITEMS).map((item) => {
    if (item.id === id) {
      const nextPurchased = !item.isPurchased;
      return {
        ...item,
        isPurchased: nextPurchased,
        purchasedAt: nextPurchased ? getTodayPersian().str : undefined,
      };
    }
    return item;
  });
  setStored(STORAGE_KEYS.SHOPPING, all);
};

export interface ScannedPurchaseEntry {
  title: string;
  quantity: number;
  unit: string;
  price: number;
  category: ShoppingItem['category'];
  matchedPendingId?: string;
}

export const batchRecordScannedPurchases = (
  homeId: string,
  entries: ScannedPurchaseEntry[],
  options: {
    purchaseDate: string;
    addToInventory: boolean;
    recordExpenseTransaction: boolean;
    storeName?: string;
    warehouseId?: string;
  }
) => {
  if (!entries.length) return { count: 0, totalAmount: 0 };

  const todayStr = options.purchaseDate || getTodayPersian().str;
  const nowTs = Date.now();
  const catLabels: Record<string, string> = {
    supermarket: 'مواد غذایی و خواربار',
    produce: 'میوه و سبزیجات',
    cleaning_supplies: 'شوینده و بهداشتی',
    tools_repairs: 'ابزار و ملزومات فنی',
    home_decor: 'لوازم و دکور خانه',
    other: 'سایر اقلام',
  };

  const warehouses = getWarehousesByHome(homeId);
  const targetWh = options.warehouseId
    ? warehouses.find((w) => w.id === options.warehouseId)
    : warehouses[0];

  let shopAll = getStored<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, INITIAL_SHOPPING_ITEMS);
  let invAll = getStored<InventoryItem[]>(STORAGE_KEYS.INVENTORY, INITIAL_INVENTORY_ITEMS);

  const newShopItems: ShoppingItem[] = [];
  let totalAmount = 0;

  entries.forEach((entry, idx) => {
    const cleanTitle = entry.title.trim();
    if (!cleanTitle) return;
    const qty = Math.max(0.1, Number(entry.quantity) || 1);
    const unit = entry.unit.trim() || 'عدد';
    const price = Math.max(0, Math.round(Number(entry.price) || 0));
    totalAmount += price;

    // Update existing pending item if matched
    let updatedExisting = false;
    if (entry.matchedPendingId) {
      shopAll = shopAll.map((item) => {
        if (item.id === entry.matchedPendingId) {
          updatedExisting = true;
          return {
            ...item,
            title: cleanTitle,
            category: entry.category,
            quantity: qty,
            unit,
            actualPrice: price,
            estimatedPrice: price,
            isPurchased: true,
            purchasedAt: todayStr,
          };
        }
        return item;
      });
    }

    if (!updatedExisting) {
      newShopItems.push({
        id: `shop_${nowTs}_${idx}`,
        homeId,
        title: cleanTitle,
        category: entry.category,
        quantity: qty,
        unit,
        estimatedPrice: price,
        actualPrice: price,
        createdAt: todayStr,
        isPurchased: true,
        purchasedAt: todayStr,
        priority: 'normal',
      });
    }

    if (options.addToInventory) {
      const existingIdx = invAll.findIndex(
        (inv) =>
          inv.homeId === homeId &&
          inv.title.trim().toLowerCase() === cleanTitle.toLowerCase() &&
          (!targetWh || !inv.warehouseId || inv.warehouseId === targetWh.id)
      );
      if (existingIdx >= 0) {
        const existing = invAll[existingIdx];
        const nextQty = existing.quantity + qty;
        invAll[existingIdx] = {
          ...existing,
          warehouseId: targetWh?.id || existing.warehouseId,
          quantity: nextQty,
          unit: unit || existing.unit,
          isLowStock: nextQty <= existing.minThreshold,
        };
      } else {
        const minThreshold = Math.max(1, Math.floor(qty / 2) || 1);
        invAll = [
          {
            id: `inv_${nowTs}_${idx}`,
            homeId,
            warehouseId: targetWh?.id,
            title: cleanTitle,
            category: catLabels[entry.category] || 'مواد غذایی و خواربار',
            quantity: qty,
            minThreshold,
            unit,
            location: targetWh?.name || 'انبارک خانه',
            isLowStock: qty <= minThreshold,
          },
          ...invAll,
        ];
      }
    }
  });

  setStored(STORAGE_KEYS.SHOPPING, [...newShopItems, ...shopAll]);
  if (options.addToInventory) {
    setStored(STORAGE_KEYS.INVENTORY, invAll);
  }

  if (options.recordExpenseTransaction && totalAmount > 0) {
    const trxAll = getStored<FinancialTransaction[]>(
      STORAGE_KEYS.TRANSACTIONS,
      INITIAL_FINANCIAL_TRANSACTIONS
    );
    const storeSuffix = options.storeName?.trim() ? ` (${options.storeName.trim()})` : '';
    const newTrx: FinancialTransaction = {
      id: `trx_${nowTs}`,
      homeId,
      type: 'expense',
      category: 'groceries',
      title: `خرید اسکن‌شده${storeSuffix} (${entries.length} قلم کالا)`,
      amount: totalAmount,
      date: todayStr,
      paymentMethod: 'card',
      notes: entries.map((e) => `${e.title} (${e.quantity} ${e.unit})`).join('، '),
    };
    setStored(STORAGE_KEYS.TRANSACTIONS, [newTrx, ...trxAll]);
  }

  return { count: entries.length, totalAmount };
};

export const deleteShoppingItem = (id: string) => {
  const all = getStored<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, INITIAL_SHOPPING_ITEMS).filter(
    (s) => s.id !== id
  );
  setStored(STORAGE_KEYS.SHOPPING, all);
};

export const getInventoryByHome = (homeId: string): InventoryItem[] => {
  const all = getStored<InventoryItem[]>(STORAGE_KEYS.INVENTORY, INITIAL_INVENTORY_ITEMS);
  return all.filter((i) => i.homeId === homeId);
};

export const addInventoryItem = (item: Omit<InventoryItem, 'id'>): InventoryItem => {
  const all = getStored<InventoryItem[]>(STORAGE_KEYS.INVENTORY, INITIAL_INVENTORY_ITEMS);
  const newItem: InventoryItem = { ...item, id: `inv_${Date.now()}` };
  setStored(STORAGE_KEYS.INVENTORY, [newItem, ...all]);
  return newItem;
};

export const updateInventoryItem = (updated: InventoryItem) => {
  const all = getStored<InventoryItem[]>(STORAGE_KEYS.INVENTORY, INITIAL_INVENTORY_ITEMS).map((inv) =>
    inv.id === updated.id
      ? { ...updated, isLowStock: updated.quantity <= updated.minThreshold }
      : inv
  );
  setStored(STORAGE_KEYS.INVENTORY, all);
};

export const updateInventoryQuantity = (id: string, delta: number) => {
  const all = getStored<InventoryItem[]>(STORAGE_KEYS.INVENTORY, INITIAL_INVENTORY_ITEMS).map((inv) => {
    if (inv.id === id) {
      const newQty = Math.max(0, inv.quantity + delta);
      return {
        ...inv,
        quantity: newQty,
        isLowStock: newQty <= inv.minThreshold,
      };
    }
    return inv;
  });
  setStored(STORAGE_KEYS.INVENTORY, all);
};

export const deleteInventoryItem = (id: string) => {
  const all = getStored<InventoryItem[]>(STORAGE_KEYS.INVENTORY, INITIAL_INVENTORY_ITEMS).filter(
    (i) => i.id !== id
  );
  setStored(STORAGE_KEYS.INVENTORY, all);
};

/* --- WAREHOUSES (MULTIPLE STORAGES PER HOME) --- */
export const getWarehousesByHome = (homeId: string): Warehouse[] => {
  const all = getStored<Warehouse[]>(STORAGE_KEYS.WAREHOUSES, []);
  return all.filter((w) => w.homeId === homeId);
};

export const addWarehouse = (
  homeId: string,
  name: string,
  description?: string
): Warehouse => {
  const all = getStored<Warehouse[]>(STORAGE_KEYS.WAREHOUSES, []);
  const newWh: Warehouse = {
    id: `wh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    homeId,
    name: name.trim(),
    description: description?.trim() || undefined,
  };
  setStored(STORAGE_KEYS.WAREHOUSES, [...all, newWh]);
  return newWh;
};

export const updateWarehouse = (updated: Warehouse) => {
  const all = getStored<Warehouse[]>(STORAGE_KEYS.WAREHOUSES, []).map((w) =>
    w.id === updated.id ? updated : w
  );
  setStored(STORAGE_KEYS.WAREHOUSES, all);
};

export const deleteWarehouse = (warehouseId: string) => {
  const all = getStored<Warehouse[]>(STORAGE_KEYS.WAREHOUSES, []).filter(
    (w) => w.id !== warehouseId
  );
  setStored(STORAGE_KEYS.WAREHOUSES, all);
  const invAll = getStored<InventoryItem[]>(STORAGE_KEYS.INVENTORY, INITIAL_INVENTORY_ITEMS).map(
    (inv) => (inv.warehouseId === warehouseId ? { ...inv, warehouseId: undefined } : inv)
  );
  setStored(STORAGE_KEYS.INVENTORY, invAll);
};

/* --- SERVICES & BILLS --- */
export const getUtilitiesByHome = (homeId: string): UtilityService[] => {
  const all = getStored<UtilityService[]>(STORAGE_KEYS.UTILITIES, INITIAL_UTILITY_SERVICES);
  return all.filter((u) => u.homeId === homeId);
};

export const addUtilityService = (service: Omit<UtilityService, 'id'>): UtilityService => {
  const all = getStored<UtilityService[]>(STORAGE_KEYS.UTILITIES, INITIAL_UTILITY_SERVICES);
  const newService: UtilityService = { ...service, id: `util_${Date.now()}` };
  setStored(STORAGE_KEYS.UTILITIES, [newService, ...all]);
  return newService;
};

export const updateUtilityService = (updated: UtilityService) => {
  const all = getStored<UtilityService[]>(STORAGE_KEYS.UTILITIES, INITIAL_UTILITY_SERVICES).map((u) =>
    u.id === updated.id ? updated : u
  );
  setStored(STORAGE_KEYS.UTILITIES, all);
};

export const toggleUtilityPayment = (
  id: string,
  receiptInfo?: { receiptNumber?: string; receiptImage?: string }
) => {
  const all = getStored<UtilityService[]>(STORAGE_KEYS.UTILITIES, INITIAL_UTILITY_SERVICES).map((u) => {
    if (u.id === id) {
      const isNowPaid = u.paymentStatus !== 'paid';
      return {
        ...u,
        paymentStatus: isNowPaid ? 'paid' : 'unpaid',
        paidAt: isNowPaid ? getTodayPersian().str : undefined,
        receiptNumber: isNowPaid ? (receiptInfo?.receiptNumber ?? u.receiptNumber) : u.receiptNumber,
        receiptImage: isNowPaid ? (receiptInfo?.receiptImage ?? u.receiptImage) : u.receiptImage,
      };
    }
    return u;
  });
  setStored(STORAGE_KEYS.UTILITIES, all);
};

export const deleteUtilityService = (id: string) => {
  const all = getStored<UtilityService[]>(STORAGE_KEYS.UTILITIES, INITIAL_UTILITY_SERVICES).filter(
    (u) => u.id !== id
  );
  setStored(STORAGE_KEYS.UTILITIES, all);
};

/* --- TASKS --- */
export const getTasksByHome = (homeId: string): TaskItem[] => {
  const all = getStored<TaskItem[]>(STORAGE_KEYS.TASKS, INITIAL_TASKS);
  return all.filter((t) => t.homeId === homeId);
};

export interface BrowserNotifPermissionResult {
  permission: NotificationPermission | 'unsupported';
  isEmbeddedFrame: boolean;
  ok: boolean;
  messageFa: string;
  messageEn: string;
}

export const isEmbeddedIframe = (): boolean => {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
};

export const triggerBrowserNotification = async (
  title: string,
  body: string,
  tagOrOptions?: string | { tag?: string; data?: Record<string, unknown> }
) => {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const tag = typeof tagOrOptions === 'string' ? tagOrOptions : tagOrOptions?.tag;
    const data = typeof tagOrOptions === 'object' ? tagOrOptions?.data : undefined;

    // 1) Prefer Service Worker showNotification — works reliably even when tab is in background!
    if ('serviceWorker' in navigator) {
      try {
        const reg =
          (await navigator.serviceWorker.getRegistration()) ||
          (await Promise.race([
            navigator.serviceWorker.ready,
            new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 1200)),
          ]));
        if (reg && 'showNotification' in reg) {
          await reg.showNotification(title, {
            body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            dir: 'rtl',
            lang: 'fa-IR',
            tag: tag || undefined,
            data: data || {},
          });
          return;
        }
      } catch {
        // Fall through to standard Notification constructor
      }
    }

    // 2) Fallback: Direct Notification API
    const notif = new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      dir: 'rtl',
      lang: 'fa-IR',
      tag: tag || undefined,
      data: data || {},
    });
    notif.onclick = () => {
      try {
        window.focus();
        if (data?.module) {
          window.dispatchEvent(new CustomEvent('homeyar:navigate-from-notif', { detail: data }));
        }
        notif.close();
      } catch {
        // Ignore focus errors
      }
    };
  } catch {
    // Silent fallback when browser blocks Notification API in restricted frame
  }
};

export const requestBrowserNotificationPermission = async (): Promise<BrowserNotifPermissionResult> => {
  const embedded = isEmbeddedIframe();
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      permission: 'unsupported',
      isEmbeddedFrame: embedded,
      ok: false,
      messageFa: 'این مرورگر از API اعلان دسکتاپ پشتیبانی نمی‌کند.',
      messageEn: 'This browser does not support desktop notifications.',
    };
  }

  try {
    const res = await Notification.requestPermission();
    if (res === 'granted') {
      void triggerBrowserNotification(
        'اعلان‌های دسکتاپ خانه‌یار فعال شد ✓',
        'از این پس هنگام ثبت وظیفه یا خرید جدید برای شما، حتی در پس‌زمینه اعلان سیستمی دریافت می‌کنید.',
        { tag: 'homeyar_notif_enabled', data: { module: 'dashboard' } }
      );
      return {
        permission: 'granted',
        isEmbeddedFrame: embedded,
        ok: true,
        messageFa: 'اعلان‌های دسکتاپ مرورگر با موفقیت فعال شد.',
        messageEn: 'Browser desktop notifications enabled.',
      };
    }

    if (embedded) {
      return {
        permission: res,
        isEmbeddedFrame: true,
        ok: false,
        messageFa:
          'مرورگر در حالت پیش‌نمایش داخلی (iframe) اجازه اعلان سیستمی نمی‌دهد؛ برای فعال‌سازی اعلان دسکتاپ، برنامه را در تب مستقل باز کنید.',
        messageEn:
          'Browser blocks notification prompts inside embedded preview frames. Open the app in a standalone tab to enable desktop alerts.',
      };
    }

    return {
      permission: res,
      isEmbeddedFrame: false,
      ok: false,
      messageFa:
        'دسترسی اعلان در مرورگر مسدود است؛ روی آیکون قفل یا تنظیمات کنار آدرس مرورگر کلیک کرده و Notifications را روی Allow قرار دهید.',
      messageEn:
        'Notifications are blocked in browser site settings. Click the lock/tune icon next to the URL and allow Notifications.',
    };
  } catch {
    return {
      permission: Notification.permission,
      isEmbeddedFrame: embedded,
      ok: false,
      messageFa: embedded
        ? 'در پیش‌نمایش داخلی مرورگر امکان نمایش اعلان دسکتاپ نیست؛ برنامه را در تب مستقل باز کنید.'
        : 'درخواست مجوز اعلان مرورگر با خطا مواجه شد.',
      messageEn: embedded
        ? 'Notification permission unavailable inside iframe; open in standalone tab.'
        : 'Failed to request browser notification permission.',
    };
  }
};

export const addTask = (task: Omit<TaskItem, 'id'>): TaskItem => {
  const all = getStored<TaskItem[]>(STORAGE_KEYS.TASKS, INITIAL_TASKS);
  const newTask: TaskItem = { ...task, id: `task_${Date.now()}` };
  setStored(STORAGE_KEYS.TASKS, [newTask, ...all]);

  const isAllMembers = task.assignedToMemberId === 'all' || !task.assignedToMemberId;

  if (isAllMembers) {
    addNotification({
      homeId: task.homeId,
      title: 'وظیفه جدید برای همه اعضای خانواده',
      message: `وظیفه «${task.title}» با مهلت ${task.dueDate} برای همه اعضای خانواده ثبت شد.`,
      targetMemberId: 'all',
      targetMemberName: 'همه اعضای خانواده',
      targetModule: 'tasks',
      targetItemId: newTask.id,
      type: 'task_assigned',
    });
  } else {
    addNotification({
      homeId: task.homeId,
      title: `وظیفه جدید برای ${task.assignedToMemberName}`,
      message: `وظیفه «${task.title}» با مهلت ${task.dueDate} به شما واگذار شد.`,
      targetMemberId: task.assignedToMemberId,
      targetMemberName: task.assignedToMemberName,
      targetModule: 'tasks',
      targetItemId: newTask.id,
      type: 'task_assigned',
    });
  }

  return newTask;
};

export const toggleTaskCompleted = (id: string) => {
  let completedTaskTitle = '';
  let completedMemberName = '';
  let taskHomeId = '';
  let justCompleted = false;

  const all = getStored<TaskItem[]>(STORAGE_KEYS.TASKS, INITIAL_TASKS).map((task) => {
    if (task.id === id) {
      const next = !task.isCompleted;
      if (next) {
        completedTaskTitle = task.title;
        completedMemberName = task.assignedToMemberName;
        taskHomeId = task.homeId;
        justCompleted = true;
      }
      return {
        ...task,
        isCompleted: next,
        completedAt: next ? getTodayPersian().str : undefined,
      };
    }
    return task;
  });
  setStored(STORAGE_KEYS.TASKS, all);

  if (justCompleted && completedTaskTitle) {
    const members = getMembersByHome(taskHomeId);
    const managers = members
      .filter((m) => m.role === 'owner' || m.role === 'admin')
      .map((m) => m.name);
    const managerLabel = managers.length > 0 ? managers.join('، ') : 'مدیر خانه';

    addNotification({
      homeId: taskHomeId,
      title: `اعلان به مدیر: تکمیل وظیفه «${completedTaskTitle}»`,
      message: `وظیفه «${completedTaskTitle}» توسط ${completedMemberName} انجام و تکمیل شد. (اطلاع‌رسانی به مدیر: ${managerLabel})`,
      targetMemberName: managerLabel,
      targetModule: 'tasks',
      targetItemId: id,
      type: 'task_completed',
    });
  }
};

export const updateTask = (updated: TaskItem) => {
  const existingList = getStored<TaskItem[]>(STORAGE_KEYS.TASKS, INITIAL_TASKS);
  const previous = existingList.find((t) => t.id === updated.id);
  const all = existingList.map((t) => (t.id === updated.id ? updated : t));
  setStored(STORAGE_KEYS.TASKS, all);

  if (
    previous &&
    !updated.isCompleted &&
    (previous.assignedToMemberId !== updated.assignedToMemberId ||
      previous.assignedToMemberName !== updated.assignedToMemberName)
  ) {
    const isAllMembers = updated.assignedToMemberId === 'all' || !updated.assignedToMemberId;
    addNotification({
      homeId: updated.homeId,
      title: isAllMembers
        ? 'واگذاری وظیفه به همه اعضای خانواده'
        : `واگذاری وظیفه به ${updated.assignedToMemberName}`,
      message: `وظیفه «${updated.title}» با مهلت ${updated.dueDate} به ${
        isAllMembers ? 'همه اعضای خانواده' : 'شما'
      } واگذار شد.`,
      targetMemberId: isAllMembers ? 'all' : updated.assignedToMemberId,
      targetMemberName: isAllMembers ? 'همه اعضای خانواده' : updated.assignedToMemberName,
      targetModule: 'tasks',
      targetItemId: updated.id,
      type: 'task_assigned',
    });
  }
};

export const deleteTask = (id: string) => {
  const all = getStored<TaskItem[]>(STORAGE_KEYS.TASKS, INITIAL_TASKS).filter((t) => t.id !== id);
  setStored(STORAGE_KEYS.TASKS, all);
};

/* --- REMINDERS --- */
export const getRemindersByHome = (homeId: string): ReminderItem[] => {
  const all = getStored<ReminderItem[]>(STORAGE_KEYS.REMINDERS, INITIAL_REMINDERS);
  return all.filter((r) => r.homeId === homeId && !r.isDismissed);
};

export const addReminder = (r: Omit<ReminderItem, 'id' | 'isDismissed'>): ReminderItem => {
  const all = getStored<ReminderItem[]>(STORAGE_KEYS.REMINDERS, INITIAL_REMINDERS);
  const newRem: ReminderItem = { ...r, id: `rem_${Date.now()}`, isDismissed: false };
  setStored(STORAGE_KEYS.REMINDERS, [newRem, ...all]);
  return newRem;
};

export const dismissReminder = (id: string) => {
  const all = getStored<ReminderItem[]>(STORAGE_KEYS.REMINDERS, INITIAL_REMINDERS).map((r) =>
    r.id === id ? { ...r, isDismissed: true } : r
  );
  setStored(STORAGE_KEYS.REMINDERS, all);
};

/* --- CALENDAR NOTES (یادداشت‌های تقویم و رویدادها) --- */
export const getCalendarNotesByHome = (homeId: string): CalendarNote[] => {
  const all = getStored<CalendarNote[]>(STORAGE_KEYS.CALENDAR_NOTES, []);
  return all.filter((n) => n.homeId === homeId);
};

export const addCalendarNote = (
  note: Omit<CalendarNote, 'id' | 'createdAt' | 'authorName'> & { authorName?: string }
): CalendarNote => {
  const all = getStored<CalendarNote[]>(STORAGE_KEYS.CALENDAR_NOTES, []);
  const currentUser = getAuthSession();
  const newNote: CalendarNote = {
    id: `cnote_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    homeId: note.homeId,
    date: note.date,
    eventId: note.eventId || undefined,
    eventTitle: note.eventTitle || undefined,
    note: note.note.trim(),
    authorName: note.authorName || currentUser?.name || 'عضو خانواده',
    createdAt: new Date().toISOString(),
  };
  setStored(STORAGE_KEYS.CALENDAR_NOTES, [newNote, ...all]);
  return newNote;
};

export const deleteCalendarNote = (id: string) => {
  const all = getStored<CalendarNote[]>(STORAGE_KEYS.CALENDAR_NOTES, []).filter((n) => n.id !== id);
  setStored(STORAGE_KEYS.CALENDAR_NOTES, all);
};

export const REMINDER_TYPE_TO_MODULE: Record<ReminderItem['type'], NavigationModule> = {
  bill: 'services',
  maintenance: 'maintenance',
  warranty: 'assets',
  document: 'documents',
  shopping: 'shopping',
  task: 'tasks',
  installment: 'installments',
  vehicle: 'vehicles',
};

export const syncReminderToTargetModule = (
  reminder: Omit<ReminderItem, 'id' | 'isDismissed'>,
  options?: { amount?: number; vehicleId?: string }
): { targetModule: NavigationModule; syncedLabel?: string } => {
  const target: NavigationModule =
    reminder.targetModule || REMINDER_TYPE_TO_MODULE[reminder.type] || 'tasks';
  const todayStr = getTodayPersian().str;
  const amount = Math.max(0, Math.round(options?.amount || 0));

  switch (target) {
    case 'tasks': {
      addTask({
        homeId: reminder.homeId,
        title: reminder.title,
        assignedToMemberId: 'all',
        assignedToMemberName: 'همه اعضای خانواده',
        priority: reminder.urgency === 'urgent' ? 'urgent' : 'normal',
        dueDate: reminder.dueDate || todayStr,
        isCompleted: false,
        category: 'یادآوری و پیگیری',
      });
      return { targetModule: 'tasks', syncedLabel: 'وظایف خانه' };
    }
    case 'shopping': {
      addShoppingItem({
        homeId: reminder.homeId,
        title: reminder.title,
        category: 'other',
        quantity: 1,
        unit: 'عدد',
        estimatedPrice: amount,
        isPurchased: false,
        priority: reminder.urgency === 'urgent' ? 'urgent' : 'normal',
      });
      return { targetModule: 'shopping', syncedLabel: 'لیست خرید' };
    }
    case 'services': {
      addUtilityService({
        homeId: reminder.homeId,
        serviceType: 'electricity',
        title: reminder.title,
        billingId: '-',
        paymentId: '-',
        provider: reminder.description?.trim() || 'قبض / خدمت خانه',
        period: reminder.dueDate || todayStr,
        billAmount: amount,
        dueDate: reminder.dueDate || todayStr,
        paymentStatus: 'unpaid',
      });
      return { targetModule: 'services', syncedLabel: 'قبوض و خدمات' };
    }
    case 'maintenance': {
      addMaintenanceIssue({
        homeId: reminder.homeId,
        title: reminder.title,
        description: reminder.description || 'ثبت‌شده از بخش یادآورها و هشدارها',
        priority: reminder.urgency === 'urgent' ? 'urgent' : 'normal',
        status: 'reported',
        reportedDate: todayStr,
        scheduledDate: reminder.dueDate || todayStr,
        cost: amount > 0 ? amount : undefined,
      });
      return { targetModule: 'maintenance', syncedLabel: 'تعمیرات و نگهداری' };
    }
    case 'documents': {
      addDocument({
        homeId: reminder.homeId,
        title: reminder.title,
        category: reminder.type === 'warranty' ? 'warranty' : 'other',
        uploadDate: todayStr,
        expiryDate: reminder.dueDate || todayStr,
        fileSize: '-',
        notes: reminder.description || 'ثبت‌شده از بخش یادآورها',
      });
      return { targetModule: 'documents', syncedLabel: 'اسناد و گارانتی‌ها' };
    }
    case 'assets': {
      addAsset({
        homeId: reminder.homeId,
        name: reminder.title,
        category: 'general',
        room: 'عمومی',
        brand: '',
        model: '',
        serialNumber: '',
        purchaseDate: todayStr,
        purchasePrice: amount,
        warrantyExpiryDate: reminder.dueDate || todayStr,
        status: 'active',
        image: '',
        notes: reminder.description || 'ثبت‌شده از بخش یادآورها',
      });
      return { targetModule: 'assets', syncedLabel: 'لوازم و دارایی‌ها' };
    }
    case 'installments': {
      addInstallment({
        homeId: reminder.homeId,
        title: reminder.title,
        category: 'other',
        lenderName: reminder.description || '',
        totalAmount: amount,
        installmentAmount: amount,
        totalInstallments: 1,
        paidInstallments: 0,
        startDate: todayStr,
        nextDueDate: reminder.dueDate || todayStr,
        autoRecordExpense: true,
        status: 'active',
        notes: reminder.description || 'ثبت‌شده از بخش یادآورها',
      });
      return { targetModule: 'installments', syncedLabel: 'اقساط و تعهدات' };
    }
    case 'vehicles': {
      const vehicles = getVehiclesByHome(reminder.homeId);
      const targetVehicle =
        vehicles.find((v) => v.id === options?.vehicleId) || vehicles[0];
      if (targetVehicle) {
        addVehicleLog({
          homeId: reminder.homeId,
          vehicleId: targetVehicle.id,
          vehicleName: targetVehicle.name,
          mainGroup: 'periodic_service',
          category: 'other',
          title: reminder.title,
          date: todayStr,
          nextDueDate: reminder.dueDate || todayStr,
          cost: amount,
          recordAsExpense: false,
          notes: reminder.description || 'ثبت‌شده از بخش یادآورها',
        });
        return { targetModule: 'vehicles', syncedLabel: `خودرو (${targetVehicle.name})` };
      }
      return { targetModule: 'vehicles' };
    }
    default:
      return { targetModule: target };
  }
};

/* --- INSTALLMENTS (اقساط) --- */
export const getInstallmentsByHome = (homeId: string): InstallmentPlan[] => {
  const all = getStored<InstallmentPlan[]>(STORAGE_KEYS.INSTALLMENTS, INITIAL_INSTALLMENTS);
  return all.filter((i) => i.homeId === homeId);
};

export const addInstallment = (plan: Omit<InstallmentPlan, 'id'>): InstallmentPlan => {
  const all = getStored<InstallmentPlan[]>(STORAGE_KEYS.INSTALLMENTS, INITIAL_INSTALLMENTS);
  const newPlan: InstallmentPlan = { ...plan, id: `inst_${Date.now()}` };
  setStored(STORAGE_KEYS.INSTALLMENTS, [newPlan, ...all]);
  return newPlan;
};

export const updateInstallment = (updated: InstallmentPlan) => {
  const all = getStored<InstallmentPlan[]>(STORAGE_KEYS.INSTALLMENTS, INITIAL_INSTALLMENTS).map((i) =>
    i.id === updated.id ? updated : i
  );
  setStored(STORAGE_KEYS.INSTALLMENTS, all);
};

export const deleteInstallment = (id: string) => {
  const all = getStored<InstallmentPlan[]>(STORAGE_KEYS.INSTALLMENTS, INITIAL_INSTALLMENTS).filter(
    (i) => i.id !== id
  );
  setStored(STORAGE_KEYS.INSTALLMENTS, all);
};

export const recordInstallmentPayment = (
  installmentId: string,
  options?: { paidAmount?: number; paidByMemberName?: string }
): InstallmentPlan | null => {
  const all = getStored<InstallmentPlan[]>(STORAGE_KEYS.INSTALLMENTS, INITIAL_INSTALLMENTS);
  const target = all.find((i) => i.id === installmentId);
  if (!target) return null;

  const todayStr = getTodayPersian().str;
  const nextPaidCount = Math.min(target.totalInstallments, target.paidInstallments + 1);
  const isNowCompleted = nextPaidCount >= target.totalInstallments;
  const targetDueIndex = isNowCompleted
    ? Math.max(0, target.totalInstallments - 1)
    : nextPaidCount;
  const nextDue = target.startDate
    ? addPersianMonths(target.startDate, targetDueIndex)
    : isNowCompleted
      ? target.nextDueDate
      : addPersianMonths(target.nextDueDate || todayStr, 1);

  const updated: InstallmentPlan = {
    ...target,
    paidInstallments: nextPaidCount,
    lastPaidDate: todayStr,
    nextDueDate: nextDue,
    status: isNowCompleted ? 'completed' : 'active',
  };

  setStored(
    STORAGE_KEYS.INSTALLMENTS,
    all.map((i) => (i.id === installmentId ? updated : i))
  );

  const amountPaid = Math.max(0, Math.round(options?.paidAmount ?? target.installmentAmount ?? 0));
  if (target.autoRecordExpense && amountPaid > 0) {
    const trxAll = getStored<FinancialTransaction[]>(
      STORAGE_KEYS.TRANSACTIONS,
      INITIAL_FINANCIAL_TRANSACTIONS
    );
    const newTrx: FinancialTransaction = {
      id: `trx_inst_${Date.now()}`,
      homeId: target.homeId,
      type: 'expense',
      category: 'taxes_insurance',
      title: `پرداخت قسط (${nextPaidCount}/${target.totalInstallments}): ${target.title}`,
      amount: amountPaid,
      date: todayStr,
      paidByMemberName: options?.paidByMemberName,
      paymentMethod: 'transfer',
      notes: target.lenderName
        ? `پرداخت قسط به ${target.lenderName}`
        : 'ثبت خودکار از بخش مدیریت اقساط',
    };
    setStored(STORAGE_KEYS.TRANSACTIONS, [newTrx, ...trxAll]);
  }

  return updated;
};

/* --- VEHICLES & SERVICE LOGS (خودرو) --- */
export const getVehiclesByHome = (homeId: string): Vehicle[] => {
  const all = getStored<Vehicle[]>(STORAGE_KEYS.VEHICLES, INITIAL_VEHICLES);
  return all.filter((v) => v.homeId === homeId);
};

export const addVehicle = (vehicle: Omit<Vehicle, 'id'>): Vehicle => {
  const all = getStored<Vehicle[]>(STORAGE_KEYS.VEHICLES, INITIAL_VEHICLES);
  const newVehicle: Vehicle = { ...vehicle, id: `veh_${Date.now()}` };
  setStored(STORAGE_KEYS.VEHICLES, [newVehicle, ...all]);
  return newVehicle;
};

export const updateVehicle = (updated: Vehicle) => {
  const all = getStored<Vehicle[]>(STORAGE_KEYS.VEHICLES, INITIAL_VEHICLES).map((v) =>
    v.id === updated.id ? updated : v
  );
  setStored(STORAGE_KEYS.VEHICLES, all);
};

export const deleteVehicle = (vehicleId: string) => {
  const all = getStored<Vehicle[]>(STORAGE_KEYS.VEHICLES, INITIAL_VEHICLES).filter(
    (v) => v.id !== vehicleId
  );
  setStored(STORAGE_KEYS.VEHICLES, all);
  const logs = getStored<VehicleServiceLog[]>(
    STORAGE_KEYS.VEHICLE_LOGS,
    INITIAL_VEHICLE_LOGS
  ).filter((l) => l.vehicleId !== vehicleId);
  setStored(STORAGE_KEYS.VEHICLE_LOGS, logs);
};

export const getVehicleLogsByHome = (homeId: string): VehicleServiceLog[] => {
  const all = getStored<VehicleServiceLog[]>(STORAGE_KEYS.VEHICLE_LOGS, INITIAL_VEHICLE_LOGS);
  return all.filter((l) => l.homeId === homeId);
};

export const addVehicleLog = (log: Omit<VehicleServiceLog, 'id'>): VehicleServiceLog => {
  const all = getStored<VehicleServiceLog[]>(STORAGE_KEYS.VEHICLE_LOGS, INITIAL_VEHICLE_LOGS);
  const newLog: VehicleServiceLog = { ...log, id: `vlog_${Date.now()}` };
  setStored(STORAGE_KEYS.VEHICLE_LOGS, [newLog, ...all]);

  // Update vehicle mileage / expiry / next oil change dates if provided
  const vehicles = getStored<Vehicle[]>(STORAGE_KEYS.VEHICLES, INITIAL_VEHICLES);
  const targetVeh = vehicles.find((v) => v.id === log.vehicleId);
  if (targetVeh) {
    const patched: Vehicle = {
      ...targetVeh,
      currentMileageKm:
        log.mileageKm && log.mileageKm > targetVeh.currentMileageKm
          ? log.mileageKm
          : targetVeh.currentMileageKm,
      nextOilChangeKm:
        log.category === 'engine_oil' && log.nextDueMileageKm
          ? log.nextDueMileageKm
          : targetVeh.nextOilChangeKm,
      nextServiceDate:
        log.mainGroup === 'periodic_service' && log.nextDueDate
          ? log.nextDueDate
          : targetVeh.nextServiceDate,
      thirdPartyInsuranceExpiry:
        log.category === 'third_party_insurance' && log.nextDueDate
          ? log.nextDueDate
          : targetVeh.thirdPartyInsuranceExpiry,
      bodyInsuranceExpiry:
        log.category === 'body_insurance' && log.nextDueDate
          ? log.nextDueDate
          : targetVeh.bodyInsuranceExpiry,
      technicalInspectionExpiry:
        log.category === 'technical_inspection' && log.nextDueDate
          ? log.nextDueDate
          : targetVeh.technicalInspectionExpiry,
    };
    setStored(
      STORAGE_KEYS.VEHICLES,
      vehicles.map((v) => (v.id === targetVeh.id ? patched : v))
    );
  }

  if (log.recordAsExpense && log.cost > 0) {
    const trxAll = getStored<FinancialTransaction[]>(
      STORAGE_KEYS.TRANSACTIONS,
      INITIAL_FINANCIAL_TRANSACTIONS
    );
    const txCat: FinancialTransaction['category'] =
      log.mainGroup === 'insurance_legal'
        ? 'taxes_insurance'
        : log.mainGroup === 'periodic_service' || log.mainGroup === 'repair_parts'
          ? 'maintenance'
          : 'other';
    const newTrx: FinancialTransaction = {
      id: `trx_veh_${Date.now()}`,
      homeId: log.homeId,
      type: 'expense',
      category: txCat,
      title: `خودرو (${log.vehicleName}): ${log.title}`,
      amount: Math.max(0, Math.round(log.cost)),
      date: log.date || getTodayPersian().str,
      paymentMethod: 'card',
      notes: log.serviceCenterName
        ? `مرکز سرویس: ${log.serviceCenterName}${log.notes ? ` — ${log.notes}` : ''}`
        : log.notes || 'ثبت خودکار از بخش مدیریت خودرو',
    };
    setStored(STORAGE_KEYS.TRANSACTIONS, [newTrx, ...trxAll]);
  }

  return newLog;
};

export const deleteVehicleLog = (logId: string) => {
  const all = getStored<VehicleServiceLog[]>(
    STORAGE_KEYS.VEHICLE_LOGS,
    INITIAL_VEHICLE_LOGS
  ).filter((l) => l.id !== logId);
  setStored(STORAGE_KEYS.VEHICLE_LOGS, all);
};

/* --- RECURRING MONTHLY BILL & EXPENSE TEMPLATES --- */
const toEngYmDigits = (val: string): string =>
  val
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

export const getCurrentJalaliYearMonthKey = (): string => {
  const today = getTodayPersian();
  return `${today.year}/${String(today.month).padStart(2, '0')}`;
};

export const getRecurringTemplatesByHome = (homeId: string): RecurringTemplate[] => {
  const all = getStored<RecurringTemplate[]>(STORAGE_KEYS.RECURRING_TEMPLATES, []);
  return all.filter((t) => t.homeId === homeId);
};

export const addRecurringTemplate = (
  tpl: Omit<RecurringTemplate, 'id' | 'createdAt'>
): RecurringTemplate => {
  const all = getStored<RecurringTemplate[]>(STORAGE_KEYS.RECURRING_TEMPLATES, []);
  const newTpl: RecurringTemplate = {
    ...tpl,
    dayOfMonth: Math.min(29, Math.max(1, Math.round(tpl.dayOfMonth || 1))),
    amount: Math.max(0, Math.round(tpl.amount || 0)),
    id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    createdAt: getTodayPersian().str,
  };
  setStored(STORAGE_KEYS.RECURRING_TEMPLATES, [newTpl, ...all]);
  return newTpl;
};

export const updateRecurringTemplate = (updated: RecurringTemplate) => {
  const all = getStored<RecurringTemplate[]>(STORAGE_KEYS.RECURRING_TEMPLATES, []).map((t) =>
    t.id === updated.id ? updated : t
  );
  setStored(STORAGE_KEYS.RECURRING_TEMPLATES, all);
};

export const deleteRecurringTemplate = (id: string) => {
  const all = getStored<RecurringTemplate[]>(STORAGE_KEYS.RECURRING_TEMPLATES, []).filter(
    (t) => t.id !== id
  );
  setStored(STORAGE_KEYS.RECURRING_TEMPLATES, all);
};

export const processDueRecurringTemplates = (
  homeId: string,
  options?: { forceCurrentMonth?: boolean }
): { generatedBills: number; generatedExpenses: number } => {
  const allTemplates = getStored<RecurringTemplate[]>(STORAGE_KEYS.RECURRING_TEMPLATES, []);
  const homeTemplates = allTemplates.filter((t) => t.homeId === homeId && t.isActive);
  if (homeTemplates.length === 0) return { generatedBills: 0, generatedExpenses: 0 };

  const today = getTodayPersian();
  const currentYm = `${today.year}/${String(today.month).padStart(2, '0')}`;
  const monthLabel = `${PERSIAN_MONTHS[today.month - 1] || ''} ${today.year}`.trim();

  const existingUtilities = getStored<UtilityService[]>(
    STORAGE_KEYS.UTILITIES,
    INITIAL_UTILITY_SERVICES
  );
  const existingTransactions = getStored<FinancialTransaction[]>(
    STORAGE_KEYS.TRANSACTIONS,
    INITIAL_FINANCIAL_TRANSACTIONS
  );

  const nextUtilities = [...existingUtilities];
  const nextTransactions = [...existingTransactions];
  let generatedBills = 0;
  let generatedExpenses = 0;
  const updatedTemplateIds = new Set<string>();

  homeTemplates.forEach((tpl) => {
    const lastNorm = tpl.lastGeneratedMonth ? toEngYmDigits(tpl.lastGeneratedMonth) : '';
    if (lastNorm === currentYm) return;
    if (!options?.forceCurrentMonth && (!tpl.autoGenerate || today.day < tpl.dayOfMonth)) {
      return;
    }

    const dueStr = formatToPersianDateStr(
      today.year,
      today.month,
      Math.min(29, Math.max(1, tpl.dayOfMonth || 1))
    );

    if (tpl.kind === 'bill') {
      const dupBill = nextUtilities.some(
        (u) =>
          u.homeId === homeId &&
          u.title === tpl.title &&
          (u.period === monthLabel || toEngYmDigits(u.dueDate).startsWith(currentYm))
      );
      if (!dupBill) {
        const bill: UtilityService = {
          id: `util_rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          homeId,
          serviceType: tpl.category || 'other',
          title: tpl.title,
          billingId: tpl.billingId || '-',
          paymentId: tpl.paymentId || '-',
          provider: tpl.provider || 'الگوی ماهانه خودکار',
          period: monthLabel,
          billAmount: Math.max(0, Math.round(tpl.amount)),
          dueDate: dueStr,
          paymentStatus: 'unpaid',
          autoPayEnabled: false,
        };
        nextUtilities.unshift(bill);
        generatedBills += 1;
      }
      updatedTemplateIds.add(tpl.id);
    } else {
      const dupTx = nextTransactions.some(
        (tx) =>
          tx.homeId === homeId &&
          tx.title === tpl.title &&
          toEngYmDigits(tx.date).startsWith(currentYm)
      );
      if (!dupTx) {
        const tx: FinancialTransaction = {
          id: `trx_rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          homeId,
          type: 'expense',
          category: (tpl.category as FinancialTransaction['category']) || 'other',
          title: tpl.title,
          amount: Math.max(0, Math.round(tpl.amount)),
          date: dueStr,
          paymentMethod: 'auto',
          notes: tpl.notes
            ? `${tpl.notes} (تولید خودکار ماهانه)`
            : 'ثبت خودکار از الگوی هزینه تکرارشونده ماهانه',
        };
        nextTransactions.unshift(tx);
        generatedExpenses += 1;
      }
      updatedTemplateIds.add(tpl.id);
    }
  });

  if (generatedBills > 0) {
    setStored(STORAGE_KEYS.UTILITIES, nextUtilities);
  }
  if (generatedExpenses > 0) {
    setStored(STORAGE_KEYS.TRANSACTIONS, nextTransactions);
  }
  if (updatedTemplateIds.size > 0) {
    setStored(
      STORAGE_KEYS.RECURRING_TEMPLATES,
      allTemplates.map((t) =>
        updatedTemplateIds.has(t.id) ? { ...t, lastGeneratedMonth: currentYm } : t
      )
    );
  }

  return { generatedBills, generatedExpenses };
};

/* --- AUTOMATIC VEHICLE MILEAGE & DOCUMENT EXPIRY ALERTS --- */
export interface VehicleDocAlertItem {
  id: string;
  kind: 'vehicle_oil' | 'vehicle_insurance' | 'vehicle_inspection' | 'document_expiry';
  severity: 'overdue' | 'urgent' | 'upcoming';
  title: string;
  subtitle: string;
  daysRemaining?: number;
  kmRemaining?: number;
  targetModule: 'vehicles' | 'documents';
  targetItemId: string;
  dueDate?: string;
}

export const computeVehicleAndDocumentAlerts = (homeId: string): VehicleDocAlertItem[] => {
  const alerts: VehicleDocAlertItem[] = [];
  const vehicles = getVehiclesByHome(homeId);
  const documents = getStored<DocumentItem[]>(STORAGE_KEYS.DOCUMENTS, INITIAL_DOCUMENTS).filter(
    (d) => d.homeId === homeId
  );
  const todayStr = getTodayPersian().str;

  vehicles.forEach((v) => {
    if (
      typeof v.nextOilChangeKm === 'number' &&
      v.nextOilChangeKm > 0 &&
      typeof v.currentMileageKm === 'number'
    ) {
      const kmRemain = v.nextOilChangeKm - v.currentMileageKm;
      if (kmRemain <= 1000) {
        const severity: VehicleDocAlertItem['severity'] =
          kmRemain <= 0 ? 'overdue' : kmRemain <= 300 ? 'urgent' : 'upcoming';
        alerts.push({
          id: `auto_oil_${v.id}`,
          kind: 'vehicle_oil',
          severity,
          title: `تعویض روغن ${v.name}`,
          subtitle:
            kmRemain <= 0
              ? `سررسید کیلومتر تعویض روغن با ${Math.abs(kmRemain).toLocaleString('fa-IR')} کیلومتر تاخیر گذشته است`
              : `تنها ${kmRemain.toLocaleString('fa-IR')} کیلومتر تا تعویض روغن بعدی باقی مانده است`,
          kmRemaining: kmRemain,
          targetModule: 'vehicles',
          targetItemId: v.id,
          dueDate: todayStr,
        });
      }
    }

    const expiryChecks: Array<{
      field?: string;
      label: string;
      kind: VehicleDocAlertItem['kind'];
      key: string;
    }> = [
      {
        field: v.thirdPartyInsuranceExpiry,
        label: 'بیمه شخص ثالث',
        kind: 'vehicle_insurance',
        key: 'ins3',
      },
      {
        field: v.bodyInsuranceExpiry,
        label: 'بیمه بدنه',
        kind: 'vehicle_insurance',
        key: 'insbody',
      },
      {
        field: v.technicalInspectionExpiry,
        label: 'معاینه فنی',
        kind: 'vehicle_inspection',
        key: 'insp',
      },
    ];

    expiryChecks.forEach(({ field, label, kind, key }) => {
      if (!field || !field.trim()) return;
      const daysLeft = getDaysUntilPersianDate(field);
      if (daysLeft <= 30) {
        const severity: VehicleDocAlertItem['severity'] =
          daysLeft < 0 ? 'overdue' : daysLeft <= 7 ? 'urgent' : 'upcoming';
        alerts.push({
          id: `auto_veh_${key}_${v.id}`,
          kind,
          severity,
          title: `${label} ${v.name}`,
          subtitle:
            daysLeft < 0
              ? `${Math.abs(daysLeft).toLocaleString('fa-IR')} روز از تاریخ انقضا گذشته است`
              : daysLeft === 0
                ? 'تاریخ انقضا امروز است'
                : `${daysLeft.toLocaleString('fa-IR')} روز تا انقضا باقی مانده`,
          daysRemaining: daysLeft,
          targetModule: 'vehicles',
          targetItemId: v.id,
          dueDate: field,
        });
      }
    });
  });

  documents.forEach((docItem) => {
    if (!docItem.expiryDate || !docItem.expiryDate.trim()) return;
    const daysLeft = getDaysUntilPersianDate(docItem.expiryDate);
    if (daysLeft <= 30) {
      const severity: VehicleDocAlertItem['severity'] =
        daysLeft < 0 ? 'overdue' : daysLeft <= 7 ? 'urgent' : 'upcoming';
      alerts.push({
        id: `auto_doc_${docItem.id}`,
        kind: 'document_expiry',
        severity,
        title: `انقضای مدرک: ${docItem.title}`,
        subtitle:
          daysLeft < 0
            ? `${Math.abs(daysLeft).toLocaleString('fa-IR')} روز از انقضای مدرک گذشته است`
            : daysLeft === 0
              ? 'تاریخ اعتبار مدرک امروز به پایان می‌رسد'
              : `${daysLeft.toLocaleString('fa-IR')} روز تا پایان اعتبار باقی مانده`,
        daysRemaining: daysLeft,
        targetModule: 'documents',
        targetItemId: docItem.id,
        dueDate: docItem.expiryDate,
      });
    }
  });

  const severityOrder = { overdue: 0, urgent: 1, upcoming: 2 };
  return alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
};

export const syncVehicleAndDocumentAlerts = (homeId: string): number => {
  const alerts = computeVehicleAndDocumentAlerts(homeId);
  if (alerts.length === 0) return 0;

  const existingReminders = getStored<ReminderItem[]>(STORAGE_KEYS.REMINDERS, INITIAL_REMINDERS);
  const homeReminders = existingReminders.filter((r) => r.homeId === homeId);
  const newReminders: ReminderItem[] = [];

  const sentCacheKey = `homeyar_auto_alert_sent_${homeId}`;
  const sentTodayMap: Record<string, string> = (() => {
    try {
      return JSON.parse(localStorage.getItem(sentCacheKey) || '{}');
    } catch {
      return {};
    }
  })();
  const todayKey = getTodayPersian().str;

  alerts.forEach((alert, idx) => {
    const marker = `[auto:${alert.id}]`;
    const alreadyExists = homeReminders.some(
      (r) => r.description?.includes(marker) || (r.title === alert.title && !r.isDismissed)
    );
    if (!alreadyExists) {
      newReminders.push({
        id: `rem_auto_${Date.now()}_${idx}`,
        homeId,
        type: alert.targetModule === 'vehicles' ? 'vehicle' : 'document',
        title: alert.title,
        description: `${alert.subtitle} ${marker}`,
        dueDate: alert.dueDate || todayKey,
        isDismissed: false,
        urgency: alert.severity === 'upcoming' ? 'normal' : 'urgent',
        targetModule: alert.targetModule,
      });
    }

    if (
      (alert.severity === 'overdue' || alert.severity === 'urgent') &&
      sentTodayMap[alert.id] !== todayKey
    ) {
      sentTodayMap[alert.id] = todayKey;
      addNotification({
        homeId,
        title: `هشدار خودکار: ${alert.title}`,
        message: alert.subtitle,
        targetModule: alert.targetModule,
        targetItemId: alert.targetItemId,
        type: 'due_alert',
      });
    }
  });

  if (newReminders.length > 0) {
    setStored(STORAGE_KEYS.REMINDERS, [...newReminders, ...existingReminders]);
  }
  try {
    localStorage.setItem(sentCacheKey, JSON.stringify(sentTodayMap));
  } catch {
    // Ignore storage quota warning
  }
  return alerts.length;
};

/* --- INITIAL EXTENDED CONSTANTS --- */
export const INITIAL_BANK_CARDS: BankCard[] = [];

export const DEFAULT_TASK_CATEGORIES: string[] = [
  'نظافت و تمیزکاری',
  'تعمیرات و تأسیسات',
  'خرید و سوپرمارکت',
  'باغبانی و گیاهان',
  'قبوض و امور اداری',
  'متفرقه و روزمره',
];

export const DEFAULT_ROOMS: string[] = [
  'آشپزخانه',
  'پذیرایی و نشیمن',
  'اتاق خواب مستر',
  'اتاق خواب کودک',
  'لاندری و شستشو',
  'بالکن و تراس',
  'پارکینگ و انباری',
  'موتورخانه محوطه استخر',
];

export const DEFAULT_SERVICE_TYPES: CustomServiceType[] = [
  { id: 'electricity', homeId: 'all', label: 'برق', iconName: 'zap', colorClass: 'text-amber-500 bg-amber-50' },
  { id: 'water', homeId: 'all', label: 'آب و فاضلاب', iconName: 'droplet', colorClass: 'text-blue-500 bg-blue-50' },
  { id: 'gas', homeId: 'all', label: 'گاز طبیعی', iconName: 'flame', colorClass: 'text-rose-500 bg-rose-50' },
  { id: 'internet', homeId: 'all', label: 'اینترنت و شبکه', iconName: 'wifi', colorClass: 'text-indigo-500 bg-indigo-50' },
  { id: 'building_charge', homeId: 'all', label: 'شارژ ساختمان', iconName: 'building', colorClass: 'text-emerald-500 bg-emerald-50' },
  { id: 'waste_cleaning', homeId: 'all', label: 'عوارض و خدمات', iconName: 'shield', colorClass: 'text-stone-500 bg-stone-50' },
];

export const DEFAULT_BANK_NAMES: string[] = [
  'بانک ملی ایران',
  'بانک ملت',
  'بانک صادرات ایران',
  'بانک تجارت',
  'بانک سپه',
  'بانک سامان',
  'بانک پاسارگاد',
  'بانک پارسیان',
  'بلو بانک (سامان)',
  'بانک اقتصاد نوین',
  'بانک شهر',
  'بانک آینده',
  'بانک رفاه کارگران',
  'بانک مسکن',
  'بانک کشاورزی',
];

export const getBankNames = (): string[] => {
  return getStored<string[]>(STORAGE_KEYS.BANK_NAMES, DEFAULT_BANK_NAMES);
};

export const addBankName = (bankName: string) => {
  const all = getBankNames();
  const trimmed = bankName.trim();
  if (trimmed && !all.includes(trimmed)) {
    setStored(STORAGE_KEYS.BANK_NAMES, [...all, trimmed]);
  }
};

export const deleteBankName = (bankName: string) => {
  const all = getBankNames().filter((b) => b !== bankName);
  setStored(STORAGE_KEYS.BANK_NAMES, all);
};

/* --- BANK CARDS CRUD --- */
export const getBankCardsByHome = (homeId: string): BankCard[] => {
  const all = getStored<BankCard[]>(STORAGE_KEYS.BANK_CARDS, INITIAL_BANK_CARDS);
  return all.filter((c) => c.homeId === homeId);
};

export const addBankCard = (card: Omit<BankCard, 'id'>): BankCard => {
  const all = getStored<BankCard[]>(STORAGE_KEYS.BANK_CARDS, INITIAL_BANK_CARDS);
  const newCard: BankCard = { ...card, id: `card_${Date.now()}` };
  setStored(STORAGE_KEYS.BANK_CARDS, [newCard, ...all]);
  return newCard;
};

export const updateBankCard = (card: BankCard) => {
  const all = getStored<BankCard[]>(STORAGE_KEYS.BANK_CARDS, INITIAL_BANK_CARDS).map((c) =>
    c.id === card.id ? card : c
  );
  setStored(STORAGE_KEYS.BANK_CARDS, all);
};

export const deleteBankCard = (id: string) => {
  const all = getStored<BankCard[]>(STORAGE_KEYS.BANK_CARDS, INITIAL_BANK_CARDS).filter(
    (c) => c.id !== id
  );
  setStored(STORAGE_KEYS.BANK_CARDS, all);
};

/* --- TASK CATEGORIES CRUD --- */
export const getTaskCategoriesByHome = (_homeId: string): string[] => {
  return getStored<string[]>(STORAGE_KEYS.TASK_CATEGORIES, DEFAULT_TASK_CATEGORIES);
};

export const addTaskCategory = (homeId: string, category: string) => {
  const all = getTaskCategoriesByHome(homeId);
  if (!all.includes(category)) {
    const updated = [...all, category];
    setStored(STORAGE_KEYS.TASK_CATEGORIES, updated);
  }
};

export const deleteTaskCategory = (homeId: string, category: string) => {
  const all = getTaskCategoriesByHome(homeId).filter((c) => c !== category);
  setStored(STORAGE_KEYS.TASK_CATEGORIES, all);
};

/* --- ROOMS CRUD --- */
export const getRoomsByHome = (_homeId: string): string[] => {
  return getStored<string[]>(STORAGE_KEYS.ROOMS, DEFAULT_ROOMS);
};

export const addRoom = (homeId: string, room: string) => {
  const all = getRoomsByHome(homeId);
  if (!all.includes(room)) {
    const updated = [...all, room];
    setStored(STORAGE_KEYS.ROOMS, updated);
  }
};

export const deleteRoom = (homeId: string, room: string) => {
  const all = getRoomsByHome(homeId).filter((r) => r !== room);
  setStored(STORAGE_KEYS.ROOMS, all);
};

/* --- CUSTOM SERVICE TYPES CRUD --- */
export const getServiceTypesByHome = (homeId: string): CustomServiceType[] => {
  const all = getStored<CustomServiceType[]>(STORAGE_KEYS.SERVICE_TYPES, DEFAULT_SERVICE_TYPES);
  return all.filter((s) => s.homeId === 'all' || s.homeId === homeId);
};

export const addServiceType = (service: Omit<CustomServiceType, 'id'>): CustomServiceType => {
  const all = getStored<CustomServiceType[]>(STORAGE_KEYS.SERVICE_TYPES, DEFAULT_SERVICE_TYPES);
  const newService: CustomServiceType = { ...service, id: `svc_type_${Date.now()}` };
  setStored(STORAGE_KEYS.SERVICE_TYPES, [...all, newService]);
  return newService;
};

export const deleteServiceType = (id: string) => {
  const all = getStored<CustomServiceType[]>(STORAGE_KEYS.SERVICE_TYPES, DEFAULT_SERVICE_TYPES).filter(
    (s) => s.id !== id
  );
  setStored(STORAGE_KEYS.SERVICE_TYPES, all);
};

/* --- IN-APP NOTIFICATIONS --- */
export const getNotificationsByHome = (homeId: string): AppNotification[] => {
  const all = getStored<AppNotification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
  return all.filter((n) => n.homeId === homeId);
};

export const addNotification = (n: Omit<AppNotification, 'id' | 'timestamp'>) => {
  const all = getStored<AppNotification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
  const currentUser = getAuthSession();
  const recentDuplicate = all.slice(0, 5).find((existing) => {
    if (
      existing.homeId !== n.homeId ||
      existing.type !== n.type ||
      existing.title !== n.title ||
      existing.message !== n.message ||
      (existing.targetMemberId || '') !== (n.targetMemberId || '')
    ) {
      return false;
    }
    const tsMatch = existing.id.match(/^notif_(\d+)/);
    if (!tsMatch) return false;
    return Date.now() - Number(tsMatch[1]) < 2000;
  });
  if (recentDuplicate) return recentDuplicate;

  const newNotification: AppNotification = {
    ...n,
    senderName: n.senderName || currentUser?.name || 'سیستم خانه‌یار',
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
    isRead: n.isRead ?? false,
  };
  setStored(STORAGE_KEYS.NOTIFICATIONS, [newNotification, ...all].slice(0, 80));

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('homeyar:notification', { detail: newNotification }));
    } catch {
      // Ignore
    }
    try {
      if ('BroadcastChannel' in window) {
        const ch = new BroadcastChannel('homeyar_notifications');
        ch.postMessage(newNotification);
        ch.close();
      }
    } catch {
      // Ignore
    }
    try {
      if (navigator.onLine !== false && currentUser?.token) {
        void fetch('/api/notifications/push', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${currentUser.token}`,
          },
          body: JSON.stringify(newNotification),
        }).catch(() => {});
      }
    } catch {
      // Ignore offline relay error
    }
  }

  return newNotification;
};

export const ingestIncomingNotification = (incoming: AppNotification) => {
  if (!incoming || !incoming.id || !incoming.homeId) return;
  const all = getStored<AppNotification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
  if (all.some((n) => n.id === incoming.id)) return;
  setStored(STORAGE_KEYS.NOTIFICATIONS, [{ ...incoming, isRead: incoming.isRead ?? false }, ...all].slice(0, 80));
};

export const markNotificationRead = (notificationId: string) => {
  const all = getStored<AppNotification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
  let changed = false;
  const next = all.map((n) => {
    if (n.id === notificationId && !n.isRead) {
      changed = true;
      return { ...n, isRead: true };
    }
    return n;
  });
  if (changed) {
    setStored(STORAGE_KEYS.NOTIFICATIONS, next);
  }
};

export const markAllNotificationsRead = (homeId: string) => {
  const all = getStored<AppNotification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
  let changed = false;
  const next = all.map((n) => {
    if (n.homeId === homeId && !n.isRead) {
      changed = true;
      return { ...n, isRead: true };
    }
    return n;
  });
  if (changed) {
    setStored(STORAGE_KEYS.NOTIFICATIONS, next);
  }
};

export const clearNotifications = (homeId: string) => {
  const all = getStored<AppNotification[]>(STORAGE_KEYS.NOTIFICATIONS, []).filter(
    (n) => n.homeId !== homeId
  );
  setStored(STORAGE_KEYS.NOTIFICATIONS, all);
};

/* --- PANEL THEME, MODE, NOTIFICATION SOUND & CATEGORY COLORS --- */
export const getAppTheme = (): PanelTheme => {
  const raw = getStored<string>(STORAGE_KEYS.THEME, 'midnight_luxury');
  return normalizePanelTheme(raw);
};

export const setAppTheme = (theme: PanelTheme) => {
  setStored(STORAGE_KEYS.THEME, normalizePanelTheme(theme));
};

export const getAppThemeMode = (): ThemeMode => {
  const raw = getStored<string>(STORAGE_KEYS.THEME_MODE, '');
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'dark';
};

export const setAppThemeMode = (mode: ThemeMode) => {
  setStored(STORAGE_KEYS.THEME_MODE, normalizeThemeMode(mode));
};

export const getCustomThemeOverrides = (): CustomThemeOverrides => {
  return getStored<CustomThemeOverrides>(STORAGE_KEYS.CUSTOM_THEME, {});
};

export const setCustomThemeOverrides = (overrides: CustomThemeOverrides) => {
  setStored(STORAGE_KEYS.CUSTOM_THEME, overrides || {});
};

export const getNotificationSettings = (): NotificationSettings => {
  const saved = getStored<Partial<NotificationSettings>>(STORAGE_KEYS.NOTIFICATION_SETTINGS, {});
  return {
    soundEnabled: saved.soundEnabled !== false,
    tone:
      saved.tone === 'bell' || saved.tone === 'soft' || saved.tone === 'none'
        ? saved.tone
        : 'chime',
  };
};

export const setNotificationSettings = (settings: NotificationSettings) => {
  setStored(STORAGE_KEYS.NOTIFICATION_SETTINGS, settings);
};

export const getSecuritySettings = (): SecuritySettings => {
  const saved = getStored<Partial<SecuritySettings>>(STORAGE_KEYS.SECURITY_SETTINGS, {});
  const rawMin = Number(saved.idleLogoutMinutes);
  const rawWarn = Number(saved.idleWarningSeconds);
  return {
    idleLogoutMinutes: Number.isFinite(rawMin) && rawMin >= 0 ? Math.min(240, Math.round(rawMin)) : 0,
    idleWarningSeconds: Number.isFinite(rawWarn) && rawWarn >= 10 ? Math.min(120, Math.round(rawWarn)) : 30,
  };
};

export const setSecuritySettings = (settings: SecuritySettings) => {
  const idleLogoutMinutes = Math.max(0, Math.min(240, Math.round(Number(settings.idleLogoutMinutes) || 0)));
  const idleWarningSeconds = Math.max(10, Math.min(120, Math.round(Number(settings.idleWarningSeconds) || 30)));
  setStored(STORAGE_KEYS.SECURITY_SETTINGS, { idleLogoutMinutes, idleWarningSeconds });
};

type CategoryColorMap = Record<string, Record<string, Record<string, string>>>;

export const getCategoryColorsByHome = (
  homeId: string,
  scope: CategoryColorScope
): Record<string, string> => {
  const all = getStored<CategoryColorMap>(STORAGE_KEYS.CATEGORY_COLORS, {});
  return all[homeId]?.[scope] || {};
};

export const setCategoryColor = (
  homeId: string,
  scope: CategoryColorScope,
  categoryKey: string,
  hexColor: string
) => {
  const all = getStored<CategoryColorMap>(STORAGE_KEYS.CATEGORY_COLORS, {});
  const next: CategoryColorMap = {
    ...all,
    [homeId]: {
      ...(all[homeId] || {}),
      [scope]: {
        ...(all[homeId]?.[scope] || {}),
        [categoryKey]: hexColor,
      },
    },
  };
  setStored(STORAGE_KEYS.CATEGORY_COLORS, next);
};

/* --- LANGUAGE PREFERENCE (Persian 'fa' & English 'en' ONLY) --- */
export const getAppLanguage = (): AppLanguage => {
  const raw = getStored<AppLanguage>(STORAGE_KEYS.LANGUAGE, 'fa');
  return raw === 'en' ? 'en' : 'fa';
};

export const setAppLanguage = (language: AppLanguage) => {
  const safe: AppLanguage = language === 'en' ? 'en' : 'fa';
  setStored(STORAGE_KEYS.LANGUAGE, safe);
  const session = getAuthSession();
  if (session) {
    setStored(STORAGE_KEYS.AUTH_SESSION, { ...session, language: safe });
    const users = getStored<UserAccount[]>(STORAGE_KEYS.USERS, []);
    setStored(
      STORAGE_KEYS.USERS,
      users.map((u) => (u.id === session.userId ? { ...u, language: safe } : u))
    );
  }
};

/* --- FIRST-TIME ONBOARDING TUTORIAL PREFERENCE --- */
export const isOnboardingDismissed = (userId?: string): boolean => {
  const map = getStored<Record<string, boolean>>(STORAGE_KEYS.ONBOARDING_DISMISSED, {});
  const key = userId && userId.trim() ? userId.trim() : 'default';
  return Boolean(map[key]);
};

export const setOnboardingDismissed = (userId: string | undefined, dismissed: boolean) => {
  const map = getStored<Record<string, boolean>>(STORAGE_KEYS.ONBOARDING_DISMISSED, {});
  const key = userId && userId.trim() ? userId.trim() : 'default';
  setStored(STORAGE_KEYS.ONBOARDING_DISMISSED, {
    ...map,
    [key]: Boolean(dismissed),
  });
};

/* --- AUTHENTICATION (REGISTER / LOGIN / SESSION) --- */
const hashPasswordClient = (raw: string): string => {
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash << 5) - hash + raw.charCodeAt(i);
    hash |= 0;
  }
  return `hy_${Math.abs(hash).toString(16)}_${raw.length}`;
};

export const getAuthSession = (): AuthSession | null => {
  return getStored<AuthSession | null>(STORAGE_KEYS.AUTH_SESSION, null);
};

export const logoutAccount = () => {
  try {
    localStorage.setItem(STORAGE_KEYS.MANUAL_LOGOUT, 'true');
    localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
  } catch {
    // Ignore storage errors
  }
  resolveInteractiveSessionRefresh(null);
  cloudActionHooks.onLogout?.();
  notifyListeners();
};

export const getCurrentUserAccountContact = (): {
  email?: string;
  phone?: string;
  isLocalAccount: boolean;
} => {
  const session = getAuthSession();
  if (!session) return { isLocalAccount: false };
  const users = getStored<UserAccount[]>(STORAGE_KEYS.USERS, []);
  const localUser = users.find(
    (u) => u.id === session.userId || (session.username && u.username === session.username)
  );
  const members = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);
  const matchingMember = members.find(
    (m) =>
      m.isCurrentUser ||
      m.id === session.userId ||
      m.name.trim().toLowerCase() === session.name.trim().toLowerCase()
  );
  const identifierEmail = isValidEmailAddress(session.identifier)
    ? normalizeAuthIdentifier(session.identifier)
    : undefined;
  return {
    email: localUser?.email || matchingMember?.email || identifierEmail,
    phone: localUser?.phone || matchingMember?.phone,
    isLocalAccount: Boolean(localUser),
  };
};

export const updateCurrentAccountProfile = async (payload: {
  name: string;
  email?: string;
  phone?: string;
  avatar?: string;
  currentPassword?: string;
  newPassword?: string;
}): Promise<AuthSession> => {
  const session = getAuthSession();
  if (!session) {
    throw new Error('لطفاً ابتدا وارد حساب کاربری خود شوید.');
  }

  const cleanName = payload.name.trim();
  if (!cleanName) {
    throw new Error('نام نمایشی نمی‌تواند خالی باشد.');
  }

  const rawEmail = (payload.email || '').trim();
  const cleanEmail = rawEmail ? normalizeAuthIdentifier(rawEmail).toLowerCase() : undefined;
  if (cleanEmail && !isValidEmailAddress(cleanEmail)) {
    throw new Error('فرمت آدرس ایمیل وارد شده معتبر نیست.');
  }

  const rawPhone = (payload.phone || '').trim();
  const cleanPhone = rawPhone
    ? normalizeAuthIdentifier(rawPhone).replace(/[\s()-]/g, '')
    : undefined;
  const cleanNewPass = (payload.newPassword || '').trim();
  if (cleanNewPass && cleanNewPass.length < 4) {
    throw new Error('رمز عبور جدید باید حداقل ۴ کاراکتر باشد.');
  }

  const previousName = session.name;
  let updatedSession: AuthSession = {
    ...session,
    name: cleanName,
  };
  let resolvedEmail = cleanEmail;
  let resolvedPhone = cleanPhone;

  if ((session.token || cloudAuthActiveFlag) && (typeof navigator === 'undefined' || navigator.onLine)) {
    const { res } = await fetchWithAuthRefresh('/api/auth/profile', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: cleanName,
        email: cleanEmail || '',
        phone: cleanPhone || '',
        avatar: payload.avatar,
        currentPassword: payload.currentPassword || undefined,
        newPassword: cleanNewPass || undefined,
        language: session.language,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) {
        throw new SessionExpiredError(data?.error);
      }
      throw new Error(data?.error || 'ذخیره اطلاعات حساب کاربری با خطا مواجه شد.');
    }
    if (data?.session) {
      updatedSession = {
        ...session,
        ...data.session,
        name: data.session.name || cleanName,
      };
    }
    if (data?.userContact) {
      resolvedEmail = data.userContact.email ?? resolvedEmail;
      resolvedPhone = data.userContact.phone ?? resolvedPhone;
    }

    // Keep local offline user cache & passwordHash synced with online server updates
    const users = getStored<UserAccount[]>(STORAGE_KEYS.USERS, []);
    const localIdx = users.findIndex(
      (u) => u.id === session.userId || (session.username && u.username === session.username)
    );
    if (localIdx >= 0) {
      users[localIdx] = {
        ...users[localIdx],
        name: cleanName,
        email: resolvedEmail ?? users[localIdx].email,
        phone: resolvedPhone ?? users[localIdx].phone,
        ...(cleanNewPass ? { passwordHash: hashPasswordClient(cleanNewPass) } : {}),
      };
      setStored(STORAGE_KEYS.USERS, users);
    }
  } else {
    const users = getStored<UserAccount[]>(STORAGE_KEYS.USERS, []);
    const localIdx = users.findIndex(
      (u) => u.id === session.userId || (session.username && u.username === session.username)
    );
    if (localIdx >= 0) {
      const targetUser = users[localIdx];
      let nextPasswordHash = targetUser.passwordHash;
      if (cleanNewPass) {
        const currentHash = hashPasswordClient((payload.currentPassword || '').trim());
        if (!payload.currentPassword || currentHash !== targetUser.passwordHash) {
          throw new Error('رمز عبور فعلی نادرست است.');
        }
        nextPasswordHash = hashPasswordClient(cleanNewPass);
      }
      users[localIdx] = {
        ...targetUser,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        passwordHash: nextPasswordHash,
      };
      setStored(STORAGE_KEYS.USERS, users);
    }
  }

  // Persist updated session locally without triggering unwanted full reloads
  localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(updatedSession));

  // Sync matching FamilyMember rows across homes
  const allMembers = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, INITIAL_FAMILY_MEMBERS);
  let membersChanged = false;
  const updatedMembers = allMembers.map((m) => {
    const matchesByCurrent = Boolean(m.isCurrentUser);
    const matchesById = m.id === session.userId;
    const matchesByName =
      m.name.trim().toLowerCase() === previousName.trim().toLowerCase();
    const matchesByEmail =
      Boolean(resolvedEmail) &&
      Boolean(m.email) &&
      m.email!.trim().toLowerCase() === resolvedEmail;
    if (matchesByCurrent || matchesById || matchesByName || matchesByEmail) {
      membersChanged = true;
      return {
        ...m,
        name: cleanName,
        email: resolvedEmail !== undefined ? resolvedEmail : m.email,
        phone: resolvedPhone !== undefined ? resolvedPhone : m.phone,
        avatar: payload.avatar !== undefined ? payload.avatar : m.avatar,
      };
    }
    return m;
  });
  if (membersChanged) {
    setStored(STORAGE_KEYS.MEMBERS, updatedMembers);
  }

  // Sync ownerName in owned homes
  const allHomes = getHomes();
  let homesChanged = false;
  const nextHomes = allHomes.map((h) => {
    if (h.ownerId === session.userId && h.ownerName !== cleanName) {
      homesChanged = true;
      return { ...h, ownerName: cleanName };
    }
    return h;
  });
  if (homesChanged) {
    setStored(STORAGE_KEYS.HOMES, nextHomes);
  }

  await cloudActionHooks.onUpdateUserProfile?.({
    name: cleanName,
    email: resolvedEmail,
    avatar: payload.avatar,
  });

  notifyListeners();
  return updatedSession;
};

export const normalizeEnglishUsername = (raw: string): string => raw.trim().toLowerCase();

export const isValidEnglishUsername = (raw: string): boolean => {
  const clean = raw.trim();
  // Must start/end cleanly and consist strictly of English letters, digits, dot, underscore, or hyphen (3..32 chars)
  return /^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/.test(clean);
};

export const containsNonEnglishCharacters = (raw: string): boolean => {
  return /[^\x00-\x7F]/.test(raw);
};

export const isValidEmailAddress = (raw: string): boolean => {
  const clean = normalizeAuthIdentifier(raw).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
};

export const isValidContactValue = (raw: string): boolean => {
  return isValidEmailAddress(raw);
};

export const registerAccount = async (payload: {
  name: string;
  username: string;
  contact?: string;
  password: string;
  language: AppLanguage;
  inviteCode?: string;
}): Promise<{ session: AuthSession; redeemedInvite?: InviteToken | null }> => {
  const cleanName = payload.name.trim();
  const cleanUsername = normalizeEnglishUsername(payload.username);
  const cleanContact = payload.contact ? normalizeAuthIdentifier(payload.contact).toLowerCase() : '';
  const cleanPassword = payload.password.trim();
  const resolvedLang: AppLanguage = payload.language === 'en' ? 'en' : 'fa';

  if (!cleanName || !cleanUsername || cleanPassword.length < 4) {
    throw new Error(
      resolvedLang === 'en'
        ? 'Please enter your full name, English username, and password (at least 4 characters).'
        : 'لطفاً نام و نام خانوادگی، نام کاربری انگلیسی و رمز عبور (حداقل ۴ کاراکتر) را وارد کنید.'
    );
  }

  if (!isValidEnglishUsername(cleanUsername)) {
    throw new Error(
      resolvedLang === 'en'
        ? 'Username must use English letters/numbers only (3-32 chars, e.g. ali_rezaei) and differ from your Persian full name.'
        : 'نام کاربری ورود باید فقط شامل حروف و اعداد انگلیسی باشد (حداقل ۳ کاراکتر بدون حروف فارسی، مثال: maryam.ahmadi).'
    );
  }

  if (cleanUsername === cleanName.trim().toLowerCase()) {
    throw new Error(
      resolvedLang === 'en'
        ? 'Login username should be distinct from your display full name.'
        : 'نام کاربری ورود باید با نام و نام خانوادگی نمایشی متفاوت باشد.'
    );
  }

  if (!cleanContact || !isValidEmailAddress(cleanContact)) {
    throw new Error(
      resolvedLang === 'en'
        ? 'Please enter a valid email address (used for password recovery).'
        : 'لطفاً یک آدرس ایمیل معتبر وارد کنید (برای ارسال کد بازیابی رمز عبور استفاده می‌شود).'
    );
  }

  const users = getStored<UserAccount[]>(STORAGE_KEYS.USERS, []);
  if (
    users.some(
      (u) =>
        normalizeEnglishUsername(u.username || u.identifier) === cleanUsername ||
        normalizeAuthIdentifier(u.identifier) === cleanUsername
    )
  ) {
    throw new Error(
      resolvedLang === 'en'
        ? 'This username is already taken. Please sign in or choose another username.'
        : 'این نام کاربری قبلاً ثبت شده است. لطفاً نام کاربری دیگری انتخاب کنید یا وارد شوید.'
    );
  }

  const trimmedInviteCode = extractInviteCode(payload.inviteCode || '');
  if (trimmedInviteCode) {
    const validInvite = await lookupInviteCode(trimmedInviteCode);
    if (!validInvite) {
      throw new Error(
        resolvedLang === 'en'
          ? 'The entered invite code is invalid or expired.'
          : 'کد دعوت وارد شده معتبر نیست یا یافت نشد.'
      );
    }
  }

  let serverSession: AuthSession | null = null;
  try {
    const res = await fetchWithTimeout('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        username: cleanUsername,
        identifier: cleanUsername,
        contact: cleanContact,
        password: cleanPassword,
        language: resolvedLang,
      }),
    }, 12000);
    if (res.ok) {
      const data = await res.json();
      if (data?.session) serverSession = data.session;
    } else {
      const errData = await res.json().catch(() => null);
      if (errData?.error) throw new Error(errData.error);
    }
  } catch (err) {
    if (!isNetworkOrTimeoutError(err) && err instanceof Error) {
      throw err;
    }
  }

  const newUser: UserAccount = {
    id: serverSession?.userId || `usr_${Date.now()}`,
    name: cleanName,
    username: cleanUsername,
    identifier: cleanUsername,
    phone: cleanContact && !cleanContact.includes('@') ? cleanContact : undefined,
    email: cleanContact && cleanContact.includes('@') ? cleanContact : undefined,
    passwordHash: hashPasswordClient(cleanPassword),
    language: resolvedLang,
    createdAt: new Date().toISOString(),
  };

  setStored(STORAGE_KEYS.USERS, [newUser, ...users]);

  const session: AuthSession = serverSession || {
    userId: newUser.id,
    name: newUser.name,
    username: newUser.username,
    identifier: newUser.username,
    language: resolvedLang,
    loggedInAt: new Date().toISOString(),
  };

  try {
    localStorage.removeItem(STORAGE_KEYS.MANUAL_LOGOUT);
  } catch {
    // Ignore
  }
  setCloudAuthActiveFlag(false);
  setStored(STORAGE_KEYS.LANGUAGE, resolvedLang);

  let redeemedInvite: InviteToken | null = null;
  if (trimmedInviteCode) {
    redeemedInvite = await redeemInviteCode(trimmedInviteCode, {
      name: cleanName,
      identifier: cleanContact || cleanUsername,
    });
  } else {
    const pulledCount = session.token
      ? await pullServerSyncBundle(session.token, { forceEvenIfCloud: true })
      : 0;
    if (pulledCount === 0 && getHomesForSession(session).length === 0) {
      ensureCleanHomeForUser({
        ownerId: newUser.id,
        ownerName: cleanName,
        username: newUser.username,
        language: resolvedLang,
        email: newUser.email,
        phone: newUser.phone,
        forceCreateNew: true,
      });
    }
  }

  setStored(STORAGE_KEYS.AUTH_SESSION, session);
  void pushServerSyncBundle(session.token);

  return { session, redeemedInvite };
};

export const loginAccount = async (payload: {
  username: string;
  password: string;
}): Promise<AuthSession> => {
  const cleanId = normalizeAuthIdentifier(payload.username);
  const cleanPassword = payload.password.trim();

  if (!cleanId || containsNonEnglishCharacters(cleanId)) {
    throw new Error('نام کاربری باید فقط با حروف انگلیسی یا ایمیل/شماره موبایل معتبر وارد شود.');
  }

  const users = getStored<UserAccount[]>(STORAGE_KEYS.USERS, []);
  const findVerifiedLocalUser = (): UserAccount | undefined =>
    users.find(
      (u) =>
        (normalizeEnglishUsername(u.username || '') === cleanId ||
          normalizeAuthIdentifier(u.identifier) === cleanId ||
          (u.email && u.email.toLowerCase() === cleanId) ||
          (u.phone && u.phone === cleanId.replace(/[\s()-]/g, ''))) &&
        u.passwordHash === hashPasswordClient(cleanPassword)
    );

  let serverMissingOrUnavailable = false;
  let serverDownError = false;

  try {
    const res = await fetchWithTimeout('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: cleanId, identifier: cleanId, password: cleanPassword }),
    }, 12000);
    if (res.ok) {
      const data = await res.json();
      if (data?.session) {
        const session = data.session as AuthSession;
        const contact = (data.userContact || {}) as { email?: string; phone?: string };
        const existingIdx = users.findIndex(
          (u) =>
            u.id === session.userId ||
            normalizeEnglishUsername(u.username || '') === normalizeEnglishUsername(session.username || '')
        );
        const syncedUser: UserAccount = {
          id: session.userId,
          name: session.name,
          username: session.username || session.identifier,
          identifier: session.username || session.identifier,
          email: contact.email || (existingIdx >= 0 ? users[existingIdx].email : undefined),
          phone: contact.phone || (existingIdx >= 0 ? users[existingIdx].phone : undefined),
          passwordHash: hashPasswordClient(cleanPassword),
          language: session.language,
          createdAt: existingIdx >= 0 ? users[existingIdx].createdAt : new Date().toISOString(),
        };
        if (existingIdx >= 0) {
          const next = [...users];
          next[existingIdx] = syncedUser;
          setStored(STORAGE_KEYS.USERS, next);
        } else {
          setStored(STORAGE_KEYS.USERS, [syncedUser, ...users]);
        }

        try {
          localStorage.removeItem(STORAGE_KEYS.MANUAL_LOGOUT);
        } catch {
          // Ignore
        }
        setCloudAuthActiveFlag(false);
        setStored(STORAGE_KEYS.LANGUAGE, session.language || 'fa');

        if (session.token) {
          await pullServerSyncBundle(session.token, { forceEvenIfCloud: true });
        }
        let visibleHomes = getHomesForSession(session);
        if (visibleHomes.length === 0) {
          const fallbackHome = ensureCleanHomeForUser({
            ownerId: session.userId,
            ownerName: session.name,
            username: session.username,
            language: session.language || 'fa',
            email: syncedUser.email,
            phone: syncedUser.phone,
          });
          visibleHomes = [fallbackHome];
        }
        const currentActive = getActiveHomeId();
        if (visibleHomes.length > 0 && !visibleHomes.some((h) => h.id === currentActive)) {
          setActiveHomeId(visibleHomes[0].id);
        }

        // Write AUTH_SESSION AFTER homes & bundle hydration so AuthGate unmounts with ready state
        setStored(STORAGE_KEYS.AUTH_SESSION, session);
        return session;
      }
    } else if (res.status === 400 || res.status === 401) {
      const errData = await res.json().catch(() => null);
      if (errData?.code === 'USER_NOT_FOUND') {
        serverMissingOrUnavailable = true;
      } else {
        throw new Error(errData?.error || 'نام کاربری یا رمز عبور مطابقت ندارد.');
      }
    } else if (res.status >= 500) {
      serverMissingOrUnavailable = true;
      serverDownError = true;
    } else {
      const errData = await res.json().catch(() => null);
      throw new Error(errData?.error || 'ورود به حساب کاربری با خطا مواجه شد.');
    }
  } catch (err) {
    if (!isNetworkOrTimeoutError(err) && err instanceof Error) {
      throw err;
    }
    serverMissingOrUnavailable = true;
    serverDownError = true;
  }

  if (serverMissingOrUnavailable) {
    const localUser = findVerifiedLocalUser();
    if (localUser) {
      let restoredSession: AuthSession | null = null;
      const memberFallbackEmail = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []).find(
        (m) =>
          (m.userId === localUser.id ||
            m.uid === localUser.id ||
            (localUser.username && m.username === localUser.username)) &&
          m.email &&
          isValidEmailAddress(m.email)
      )?.email;
      const resolvedRecoveryEmail =
        localUser.email && isValidEmailAddress(localUser.email)
          ? localUser.email
          : memberFallbackEmail;

      const rawFallbackUsername = localUser.username || localUser.identifier || 'homeyar_user';
      const sanitizedFallbackUsername = isValidEnglishUsername(rawFallbackUsername)
        ? normalizeEnglishUsername(rawFallbackUsername)
        : (rawFallbackUsername.split('@')[0] || 'homeyar_user')
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, '_')
            .replace(/^[^a-z0-9]+/, 'u_')
            .padEnd(3, '0')
            .slice(0, 32);

      // If account exists in this browser and server lost it, re-sync safely
      if (!serverDownError) {
        try {
          const regRes = await fetchWithTimeout('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: localUser.name,
              username: sanitizedFallbackUsername,
              identifier: sanitizedFallbackUsername,
              contact: resolvedRecoveryEmail,
              phone: localUser.phone,
              password: cleanPassword,
              language: localUser.language,
              rehydrateWithoutEmail: !resolvedRecoveryEmail,
            }),
          }, 10000);
          if (regRes.ok) {
            const regData = await regRes.json();
            if (regData?.session) {
              restoredSession = regData.session as AuthSession;
            }
          } else if (regRes.status === 409) {
            const retryLogin = await fetchWithTimeout('/api/auth/login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                username: sanitizedFallbackUsername,
                identifier: sanitizedFallbackUsername,
                password: cleanPassword,
              }),
            }, 10000);
            if (retryLogin.ok) {
              const retryData = await retryLogin.json();
              if (retryData?.session) {
                restoredSession = retryData.session as AuthSession;
              }
            }
          }
        } catch {
          // Proceed with verified local session when offline
        }
      }

      if (restoredSession && restoredSession.userId !== localUser.id && !cloudAuthActiveFlag) {
        const oldUserId = localUser.id;
        const nextUserId = restoredSession.userId;
        setStored(
          STORAGE_KEYS.USERS,
          users.map((u) =>
            u.id === oldUserId
              ? { ...u, id: nextUserId, username: restoredSession!.username || u.username }
              : u
          )
        );
        const allHomes = getHomes();
        if (allHomes.some((h) => h.ownerId === oldUserId)) {
          setStored(
            STORAGE_KEYS.HOMES,
            allHomes.map((h) => (h.ownerId === oldUserId ? { ...h, ownerId: nextUserId } : h))
          );
        }
        const allMembers = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);
        if (
          allMembers.some(
            (m) => m.userId === oldUserId || m.uid === oldUserId
          )
        ) {
          setStored(
            STORAGE_KEYS.MEMBERS,
            allMembers.map((m) =>
              m.userId === oldUserId || m.uid === oldUserId
                ? {
                    ...m,
                    userId: nextUserId,
                    uid: nextUserId,
                    username: m.username || restoredSession!.username,
                  }
                : m
            )
          );
        }
      }

      const session: AuthSession = restoredSession || {
        userId: localUser.id,
        name: localUser.name,
        username: sanitizedFallbackUsername,
        identifier: sanitizedFallbackUsername,
        language: localUser.language,
        loggedInAt: new Date().toISOString(),
      };
      try {
        localStorage.removeItem(STORAGE_KEYS.MANUAL_LOGOUT);
      } catch {
        // Ignore
      }
      setCloudAuthActiveFlag(false);
      setStored(STORAGE_KEYS.LANGUAGE, localUser.language);
      let visibleHomes = getHomesForSession(session);
      if (visibleHomes.length === 0) {
        const fallbackHome = ensureCleanHomeForUser({
          ownerId: session.userId,
          ownerName: session.name,
          username: session.username,
          language: localUser.language || 'fa',
          email: localUser.email,
          phone: localUser.phone,
        });
        visibleHomes = [fallbackHome];
      }
      const currentActive = getActiveHomeId();
      if (visibleHomes.length > 0 && !visibleHomes.some((h) => h.id === currentActive)) {
        setActiveHomeId(visibleHomes[0].id);
      }
      setStored(STORAGE_KEYS.AUTH_SESSION, session);
      if (session.token) {
        void pushServerSyncBundle(session.token, { forceOverwrite: true });
      }
      return session;
    }

    if (serverDownError) {
      throw new Error('ارتباط با سرور احراز هویت برقرار نشد. لطفاً اتصال اینترنت یا وضعیت سرور را بررسی کنید.');
    }
  }

  throw new Error('نام کاربری یا رمز عبور مطابقت ندارد. در صورت نداشتن حساب، ابتدا ثبت‌نام کنید.');
};

export const normalizeAuthIdentifier = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());

export const getRegisteredUsers = (): UserAccount[] => {
  return getStored<UserAccount[]>(STORAGE_KEYS.USERS, []);
};

export const findUserForMember = (member: FamilyMember): UserAccount | undefined => {
  const users = getRegisteredUsers();
  const memberUserId = member.userId || member.uid || '';
  const memberUsername = member.username ? normalizeEnglishUsername(member.username) : '';
  const phoneNorm = member.phone ? normalizeAuthIdentifier(member.phone) : '';
  const emailNorm = member.email ? normalizeAuthIdentifier(member.email) : '';
  const nameNorm = member.name.trim().toLowerCase();

  return users.find(
    (u) =>
      (memberUserId && u.id === memberUserId) ||
      (memberUsername &&
        (normalizeEnglishUsername(u.username || '') === memberUsername ||
          normalizeAuthIdentifier(u.identifier) === memberUsername)) ||
      (phoneNorm && (u.phone === phoneNorm || normalizeAuthIdentifier(u.identifier) === phoneNorm)) ||
      (emailNorm && (u.email === emailNorm || normalizeAuthIdentifier(u.identifier) === emailNorm)) ||
      u.name.trim().toLowerCase() === nameNorm
  );
};

export const registerMemberAccountByAdmin = async (payload: {
  homeId: string;
  homeName?: string;
  name: string;
  username: string;
  phone?: string;
  email?: string;
  password: string;
  relation: string;
  role: UserRole;
  language?: AppLanguage;
  avatar?: string;
  createdByName?: string;
}): Promise<{ user: UserAccount; member: FamilyMember }> => {
  const cleanName = payload.name.trim();
  const cleanUsername = normalizeEnglishUsername(payload.username);
  const cleanPhone = payload.phone ? normalizeAuthIdentifier(payload.phone) : '';
  const cleanEmail = payload.email ? normalizeAuthIdentifier(payload.email) : '';
  const cleanPassword = payload.password.trim();
  const resolvedLang: AppLanguage = payload.language === 'en' ? 'en' : 'fa';

  if (!cleanName || !cleanUsername || cleanPassword.length < 4) {
    throw new Error('نام و نام خانوادگی، نام کاربری انگلیسی و رمز عبور اولیه (حداقل ۴ کاراکتر) الزامی است.');
  }

  if (!isValidEnglishUsername(cleanUsername)) {
    throw new Error('نام کاربری عضو باید فقط با حروف و اعداد انگلیسی (حداقل ۳ کاراکتر، مثل sara_mohammadi) وارد شود.');
  }

  const isAdminRole = payload.role === 'admin' || payload.role === 'owner';
  if (isAdminRole && (!cleanEmail || !isValidEmailAddress(cleanEmail))) {
    throw new Error('برای ثبت کاربر با دسترسی «مدیر خانواده» یا «مالک»، وارد کردن یک آدرس ایمیل معتبر الزامی است.');
  }
  if (cleanEmail && !isValidEmailAddress(cleanEmail)) {
    throw new Error('فرمت آدرس ایمیل وارد شده معتبر نیست.');
  }

  const requestBody = JSON.stringify({
    homeId: payload.homeId,
    homeName: payload.homeName || getHomes().find((h) => h.id === payload.homeId)?.name || 'خانه من',
    name: cleanName,
    username: cleanUsername,
    identifier: cleanUsername,
    email: cleanEmail || undefined,
    phone: cleanPhone || undefined,
    password: cleanPassword,
    language: resolvedLang,
    role: payload.role,
    relation: payload.relation.trim() || 'عضو خانواده',
    avatar: payload.avatar || '👨‍💻',
  });

  let serverUserId: string | undefined;
  let activeToken: string | undefined = getAuthSession()?.token;
  try {
    const { res, usedToken } = await fetchWithAuthRefresh('/api/auth/admin-register-member', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: requestBody,
    });
    activeToken = usedToken || getAuthSession()?.token;
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (typeof data?.userId === 'string' && data.userId) {
        serverUserId = data.userId;
      }
    } else {
      const errData = await res.json().catch(() => null);
      if (res.status === 401) {
        throw new SessionExpiredError(errData?.error);
      }
      if (errData?.error) throw new Error(errData.error);
    }
  } catch (err) {
    if (err instanceof Error && !err.message.toLowerCase().includes('fetch')) {
      throw err;
    }
  }

  const users = getRegisteredUsers();
  const existingIdx = users.findIndex(
    (u) =>
      (serverUserId && u.id === serverUserId) ||
      normalizeEnglishUsername(u.username || u.identifier) === cleanUsername ||
      normalizeAuthIdentifier(u.identifier) === cleanUsername
  );
  const resolvedUserId =
    serverUserId || (existingIdx >= 0 ? users[existingIdx].id : `usr_${Date.now()}`);

  const newUser: UserAccount = {
    id: resolvedUserId,
    name: cleanName,
    username: cleanUsername,
    identifier: cleanUsername,
    phone: cleanPhone || (existingIdx >= 0 ? users[existingIdx].phone : undefined),
    email: cleanEmail || (existingIdx >= 0 ? users[existingIdx].email : undefined),
    passwordHash: hashPasswordClient(cleanPassword),
    language: resolvedLang,
    createdAt: existingIdx >= 0 ? users[existingIdx].createdAt : new Date().toISOString(),
  };

  if (existingIdx >= 0) {
    const nextUsers = [...users];
    nextUsers[existingIdx] = newUser;
    setStored(STORAGE_KEYS.USERS, nextUsers);
  } else {
    setStored(STORAGE_KEYS.USERS, [newUser, ...users]);
  }

  const allMembers = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, INITIAL_FAMILY_MEMBERS);
  const existingMember = allMembers.find(
    (m) =>
      m.homeId === payload.homeId &&
      (m.userId === resolvedUserId ||
        m.uid === resolvedUserId ||
        (m.username && normalizeEnglishUsername(m.username) === cleanUsername) ||
        (cleanPhone && m.phone && normalizeAuthIdentifier(m.phone) === cleanPhone) ||
        (cleanEmail && m.email && normalizeAuthIdentifier(m.email) === cleanEmail) ||
        m.name.trim().toLowerCase() === cleanName.toLowerCase())
  );

  let resolvedMember: FamilyMember;
  if (existingMember) {
    resolvedMember = {
      ...existingMember,
      userId: resolvedUserId,
      uid: resolvedUserId,
      username: cleanUsername,
      name: cleanName,
      relation: payload.relation.trim() || existingMember.relation,
      role: payload.role,
      email: cleanEmail || existingMember.email,
      phone: cleanPhone || existingMember.phone,
      avatar: payload.avatar || existingMember.avatar,
    };
    updateFamilyMember(resolvedMember);
  } else {
    resolvedMember = addFamilyMember({
      homeId: payload.homeId,
      userId: resolvedUserId,
      uid: resolvedUserId,
      username: cleanUsername,
      name: cleanName,
      relation: payload.relation.trim() || 'عضو خانواده',
      role: payload.role,
      email: cleanEmail,
      phone: cleanPhone,
      avatar: payload.avatar || '👨‍💻',
      joinedDate: getTodayPersian().str,
    });
  }

  addNotification({
    homeId: payload.homeId,
    title: `ایجاد حساب ورود برای ${cleanName}`,
    message: `حساب کاربری ${cleanName} (نام کاربری: ${cleanUsername}) توسط ${payload.createdByName || 'مدیر خانه'} به‌صورت مستقیم ثبت شد.`,
    targetMemberName: cleanName,
    type: 'system',
  });

  // Immediately mirror full home bundle to server so the new user can sign in from any browser/device
  await pushServerSyncBundle(activeToken, { allowInCloudMode: true, forceOverwrite: true });

  return { user: newUser, member: resolvedMember };
};

export interface PasswordResetDeliveryInfo {
  success: boolean;
  deliveryChannel: 'email' | 'sms';
  maskedDestination: string;
  expiresInMinutes: number;
}

export const requestPasswordReset = async (
  rawIdentifier: string
): Promise<PasswordResetDeliveryInfo> => {
  const cleanId = normalizeAuthIdentifier(rawIdentifier);
  if (!cleanId) {
    throw new Error('لطفاً نام کاربری یا ایمیل ثبت‌شده خود را وارد کنید.');
  }

  let res: Response;
  try {
    res = await fetch('/api/auth/request-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: cleanId, preferredChannel: 'email' }),
    });
  } catch {
    throw new Error('ارتباط با سرور برای ارسال کد تایید برقرار نشد. لطفاً اتصال اینترنت را بررسی کنید.');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      data?.error || 'امکان ارسال کد بازیابی رمز عبور به ایمیل در حال حاضر وجود ندارد.'
    );
  }

  return {
    success: true,
    deliveryChannel: data?.deliveryChannel === 'sms' ? 'sms' : 'email',
    maskedDestination: String(data?.maskedDestination || '***'),
    expiresInMinutes: Number(data?.expiresInMinutes || 10),
  };
};

export const resolveAdminEmailForWipe = (
  members: FamilyMember[],
  activeMember?: FamilyMember
): string => {
  const session = getAuthSession();
  if (session?.identifier && isValidEmailAddress(session.identifier)) {
    return normalizeAuthIdentifier(session.identifier);
  }

  const users = getRegisteredUsers();
  if (session) {
    const matchedUser = users.find(
      (u) =>
        u.id === session.userId ||
        (session.username &&
          normalizeEnglishUsername(u.username || u.identifier) ===
            normalizeEnglishUsername(session.username))
    );
    if (matchedUser?.email && isValidEmailAddress(matchedUser.email)) {
      return normalizeAuthIdentifier(matchedUser.email);
    }
  }

  if (activeMember?.email && isValidEmailAddress(activeMember.email)) {
    return normalizeAuthIdentifier(activeMember.email);
  }

  const adminWithEmail = members.find(
    (m) => (m.role === 'owner' || m.role === 'admin') && m.email && isValidEmailAddress(m.email)
  );
  if (adminWithEmail?.email) {
    return normalizeAuthIdentifier(adminWithEmail.email);
  }

  return '';
};

export const requestDataWipeVerificationCode = async (payload: {
  email: string;
  userName?: string;
  language?: AppLanguage;
}): Promise<{ success: boolean; maskedDestination: string; expiresInMinutes: number }> => {
  const session = getAuthSession();
  const cleanEmail = normalizeAuthIdentifier(payload.email);
  if (!cleanEmail || !isValidEmailAddress(cleanEmail)) {
    throw new Error(
      'برای حساب مدیر هیچ آدرس ایمیل معتبری ثبت نشده است. لطفاً ابتدا در بخش «اعضای خانواده» یک ایمیل معتبر برای مدیر ثبت کنید.'
    );
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }

  let res: Response;
  try {
    res = await fetch('/api/auth/request-wipe-code', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        identifier: session?.username || session?.identifier || cleanEmail,
        email: cleanEmail,
        userName: payload.userName || session?.name || 'مدیر خانه',
        language: payload.language || getAppLanguage(),
      }),
    });
  } catch {
    throw new Error(
      'ارتباط با سرور برای ارسال کد تایید ایمیل برقرار نشد. لطفاً اتصال اینترنت را بررسی کنید.'
    );
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      data?.error || 'امکان ارسال کد تایید پاک‌سازی به ایمیل در حال حاضر وجود ندارد.'
    );
  }

  return {
    success: true,
    maskedDestination: String(data?.maskedDestination || cleanEmail),
    expiresInMinutes: Number(data?.expiresInMinutes || 10),
  };
};

export const verifyDataWipeCode = async (payload: {
  email: string;
  code: string;
}): Promise<boolean> => {
  const session = getAuthSession();
  const cleanEmail = normalizeAuthIdentifier(payload.email);
  const cleanCode = normalizeAuthIdentifier(payload.code);

  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('لطفاً کد تایید ۶ رقمی ارسال‌شده به ایمیل را به‌طور کامل وارد کنید.');
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }

  let res: Response;
  try {
    res = await fetch('/api/auth/verify-wipe-code', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        identifier: session?.username || session?.identifier || cleanEmail,
        email: cleanEmail,
        code: cleanCode,
      }),
    });
  } catch {
    throw new Error('ارتباط با سرور برای بررسی کد تایید برقرار نشد. لطفاً اتصال اینترنت را بررسی کنید.');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.verified) {
    throw new Error(data?.error || 'کد تایید وارد شده نادرست یا منقضی شده است.');
  }

  return true;
};

export const resetPasswordSelfService = async (payload: {
  identifier: string;
  verificationInput: string;
  newPassword: string;
}): Promise<void> => {
  const cleanId = normalizeAuthIdentifier(payload.identifier);
  const cleanVerify = normalizeAuthIdentifier(payload.verificationInput);
  const cleanPass = payload.newPassword.trim();

  if (!cleanId || !/^\d{6}$/.test(cleanVerify) || cleanPass.length < 4) {
    throw new Error('کد تایید ۶ رقمی ارسال‌شده به ایمیل و رمز عبور جدید (حداقل ۴ کاراکتر) الزامی است.');
  }

  let res: Response;
  try {
    res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'self',
        identifier: cleanId,
        verificationInput: cleanVerify,
        newPassword: cleanPass,
      }),
    });
  } catch {
    throw new Error('ارتباط با سرور برقرار نشد. لطفاً اتصال اینترنت را بررسی کنید.');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || 'کد تایید وارد شده نادرست یا منقضی شده است.');
  }

  // Sync local offline password cache ONLY after server OTP verification succeeded
  const users = getRegisteredUsers();
  const idx = users.findIndex(
    (u) =>
      normalizeEnglishUsername(u.username || '') === cleanId ||
      normalizeAuthIdentifier(u.identifier) === cleanId ||
      (u.email && u.email.toLowerCase() === cleanId) ||
      (u.phone && u.phone === cleanId.replace(/[\s()-]/g, ''))
  );
  if (idx >= 0) {
    const nextUsers = [...users];
    nextUsers[idx] = { ...nextUsers[idx], passwordHash: hashPasswordClient(cleanPass) };
    setStored(STORAGE_KEYS.USERS, nextUsers);
  }
};

export const resetPasswordByAdmin = async (payload: {
  homeId: string;
  memberName: string;
  identifier: string;
  newPassword: string;
  adminName: string;
}): Promise<UserAccount> => {
  const cleanId = normalizeEnglishUsername(payload.identifier);
  const cleanPass = payload.newPassword.trim();

  if (!cleanId || cleanPass.length < 4) {
    throw new Error('نام کاربری انگلیسی و رمز عبور جدید (حداقل ۴ کاراکتر) را وارد کنید.');
  }
  if (!isValidEnglishUsername(cleanId)) {
    throw new Error('نام کاربری باید فقط با حروف و اعداد انگلیسی وارد شود.');
  }

  let serverUserId: string | undefined;
  let activeToken: string | undefined = getAuthSession()?.token;
  try {
    const { res, usedToken } = await fetchWithAuthRefresh('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        homeId: payload.homeId,
        mode: 'admin',
        identifier: cleanId,
        newPassword: cleanPass,
        name: payload.memberName.trim(),
      }),
    });
    activeToken = usedToken || getAuthSession()?.token;
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (typeof data?.userId === 'string' && data.userId) {
        serverUserId = data.userId;
      }
    } else {
      const errData = await res.json().catch(() => null);
      if (res.status === 401) {
        throw new SessionExpiredError(errData?.error);
      }
      if (errData?.error) throw new Error(errData.error);
    }
  } catch (err) {
    if (err instanceof Error && !err.message.toLowerCase().includes('fetch')) {
      throw err;
    }
  }

  const users = getRegisteredUsers();
  const idx = users.findIndex(
    (u) =>
      (serverUserId && u.id === serverUserId) ||
      normalizeEnglishUsername(u.username || '') === cleanId ||
      normalizeAuthIdentifier(u.identifier) === cleanId ||
      u.name.trim().toLowerCase() === payload.memberName.trim().toLowerCase()
  );

  const resolvedUserId = serverUserId || (idx >= 0 ? users[idx].id : `usr_${Date.now()}`);
  let updatedUser: UserAccount;
  if (idx >= 0) {
    updatedUser = {
      ...users[idx],
      id: resolvedUserId,
      username: cleanId,
      identifier: cleanId,
      passwordHash: hashPasswordClient(cleanPass),
    };
    const nextUsers = [...users];
    nextUsers[idx] = updatedUser;
    setStored(STORAGE_KEYS.USERS, nextUsers);
  } else {
    updatedUser = {
      id: resolvedUserId,
      name: payload.memberName.trim(),
      username: cleanId,
      identifier: cleanId,
      passwordHash: hashPasswordClient(cleanPass),
      language: getAppLanguage(),
      createdAt: new Date().toISOString(),
    };
    setStored(STORAGE_KEYS.USERS, [updatedUser, ...users]);
  }

  // Bind userId & username onto the matching FamilyMember in this home
  const members = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);
  const normMemName = payload.memberName.trim().toLowerCase();
  const matchedMem = members.find(
    (m) =>
      m.homeId === payload.homeId &&
      (m.userId === resolvedUserId ||
        m.uid === resolvedUserId ||
        (m.username && normalizeEnglishUsername(m.username) === cleanId) ||
        m.name.trim().toLowerCase() === normMemName)
  );
  if (matchedMem) {
    updateFamilyMember({
      ...matchedMem,
      userId: resolvedUserId,
      uid: resolvedUserId,
      username: cleanId,
    });
  }

  addNotification({
    homeId: payload.homeId,
    title: `بازنشانی رمز عبور برای ${payload.memberName}`,
    message: `رمز عبور حساب کاربری ${payload.memberName} توسط مدیر (${payload.adminName}) به‌روزرسانی شد.`,
    targetMemberName: payload.memberName,
    type: 'system',
  });

  await pushServerSyncBundle(activeToken, { allowInCloudMode: true, forceOverwrite: true });

  return updatedUser;
};

/* --- INVITE LINKS & CODES --- */
const generateSecureInviteCode16 = (): string => {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*_-+=';
  const all = upper + lower + digits + symbols;

  const getRandIndex = (max: number) => {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return arr[0] % max;
    }
    return Math.floor(Math.random() * max);
  };

  // Guarantee at least one from each character class in the 16 chars
  const chars = [
    upper[getRandIndex(upper.length)],
    lower[getRandIndex(lower.length)],
    digits[getRandIndex(digits.length)],
    symbols[getRandIndex(symbols.length)],
  ];
  while (chars.length < 16) {
    chars.push(all[getRandIndex(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getRandIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

export const getHomeInvites = (homeId: string): InviteToken[] => {
  return getStored<InviteToken[]>(STORAGE_KEYS.INVITES, []).filter((i) => i.homeId === homeId);
};

export const createHomeInvite = async (payload: {
  homeId: string;
  homeName: string;
  role: UserRole;
  relation: string;
  invitedName?: string;
  createdByName: string;
}): Promise<InviteToken> => {
  const code = generateSecureInviteCode16();
  const invite: InviteToken = {
    code,
    homeId: payload.homeId,
    homeName: payload.homeName,
    role: payload.role,
    relation: payload.relation || 'عضو خانواده',
    invitedName: payload.invitedName?.trim() || undefined,
    createdByName: payload.createdByName || 'مدیر خانه',
    createdAt: getTodayPersian().str,
    redeemedCount: 0,
  };

  try {
    await cloudActionHooks.onCreateInvite?.(invite);
  } catch {
    // Cloud optional when offline
  }

  try {
    const { res } = await fetchWithAuthRefresh('/api/invites/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invite),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => null);
      if (res.status === 401) {
        throw new SessionExpiredError(errData?.error);
      }
      if (res.status === 403 && errData?.error) {
        throw new Error(errData.error);
      }
    }
  } catch (err) {
    if (err instanceof SessionExpiredError) throw err;
    if (err instanceof Error && !err.message.toLowerCase().includes('fetch') && err.message.includes('فقط مدیر')) {
      throw err;
    }
    // Works offline locally when server unreachable
  }

  const all = getStored<InviteToken[]>(STORAGE_KEYS.INVITES, []);
  setStored(STORAGE_KEYS.INVITES, [invite, ...all]);
  return invite;
};

export const updateHomeInvite = async (
  code: string,
  patch: { invitedName?: string; relation?: string; role?: UserRole }
): Promise<InviteToken | null> => {
  const all = getStored<InviteToken[]>(STORAGE_KEYS.INVITES, []);
  const target = all.find((i) => i.code === code);
  if (!target) return null;

  const updated: InviteToken = {
    ...target,
    invitedName:
      patch.invitedName !== undefined
        ? patch.invitedName.trim() || undefined
        : target.invitedName,
    relation: patch.relation !== undefined ? patch.relation.trim() || target.relation : target.relation,
    role: patch.role ?? target.role,
  };

  setStored(
    STORAGE_KEYS.INVITES,
    all.map((i) => (i.code === code ? updated : i))
  );

  try {
    await cloudActionHooks.onUpdateInvite?.(updated);
  } catch {
    // Cloud optional when offline
  }

  try {
    await fetchWithAuthRefresh(`/api/invites/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invitedName: updated.invitedName ?? '',
        relation: updated.relation,
        role: updated.role,
      }),
    });
  } catch {
    // Offline fallback supported
  }

  return updated;
};

export const deleteHomeInvite = async (code: string): Promise<void> => {
  const all = getStored<InviteToken[]>(STORAGE_KEYS.INVITES, []);
  setStored(
    STORAGE_KEYS.INVITES,
    all.filter((i) => i.code !== code)
  );

  try {
    await cloudActionHooks.onDeleteInvite?.(code);
  } catch {
    // Cloud optional when offline
  }

  try {
    await fetchWithAuthRefresh(`/api/invites/${encodeURIComponent(code)}`, {
      method: 'DELETE',
    });
  } catch {
    // Offline fallback supported
  }
};

export const extractInviteCode = (rawInput: string): string => {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  if (trimmed.includes('invite=')) {
    try {
      const idx = trimmed.indexOf('invite=');
      const after = trimmed.slice(idx + 'invite='.length).split('&')[0].split('#')[0];
      return decodeURIComponent(after).trim();
    } catch {
      return trimmed;
    }
  }
  return trimmed;
};

export const lookupInviteCode = async (rawCode: string): Promise<InviteToken | null> => {
  const code = extractInviteCode(rawCode);
  if (!code) return null;

  const local = getStored<InviteToken[]>(STORAGE_KEYS.INVITES, []).find(
    (i) => i.code === code || i.code.toUpperCase() === code.toUpperCase()
  );
  if (local) return local;

  try {
    const cloudInv = await cloudActionHooks.onLookupInvite?.(code);
    if (cloudInv) return cloudInv;
  } catch {
    // Fallback below
  }

  try {
    const res = await fetchWithTimeout(`/api/invites/${encodeURIComponent(code)}`, {}, 8000);
    if (res.ok) {
      const data = await res.json();
      if (data?.invite) return data.invite as InviteToken;
    }
  } catch {
    // Ignore network failure
  }
  return null;
};

export const redeemInviteCode = async (
  rawCode: string,
  userInfo: { name: string; identifier: string }
): Promise<InviteToken | null> => {
  const code = extractInviteCode(rawCode);
  if (!code) return null;

  let invite = await lookupInviteCode(code);
  try {
    await cloudActionHooks.onRedeemInvite?.(code);
  } catch {
    // Fallback below
  }
  try {
    const session = getAuthSession();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (session?.token) {
      headers.Authorization = `Bearer ${session.token}`;
    }
    const res = await fetchWithTimeout('/api/invites/redeem', {
      method: 'POST',
      headers,
      body: JSON.stringify({ code }),
    }, 10000);
    if (res.ok) {
      const data = await res.json();
      if (data?.invite) invite = data.invite;
    }
  } catch {
    // Offline fallback
  }

  if (!invite) {
    throw new Error('کد دعوت وارد شده معتبر نیست یا یافت نشد.');
  }

  // Pull server-synced home bundle if joining via non-Google session
  if (!cloudAuthActiveFlag) {
    await pullServerSyncBundle(undefined, { forceEvenIfCloud: true });
  }

  // Ensure invited home exists locally (if redeemed from another browser/device session)
  const homes = getHomes();
  const targetHome = homes.find((h) => h.id === invite!.homeId);
  if (!targetHome) {
    const importedHome: Home = {
      id: invite.homeId,
      name: invite.homeName,
      type: 'apartment',
      address: '',
      city: '',
      areaSqm: 0,
      ownerId: 'owner_invited',
      ownerName: invite.createdByName,
      userRole: invite.role,
      image: defaultHeroHomeImg,
      createdAt: getTodayPersian().str,
    };
    setStored(STORAGE_KEYS.HOMES, [importedHome, ...homes]);
  }

  const activeSession = getAuthSession();
  // Add user to home members roster (or bind userId/uid/username on existing record)
  const allMembers = getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, []);
  const existingIdx = allMembers.findIndex(
    (m) =>
      m.homeId === invite!.homeId &&
      ((activeSession?.userId && (m.userId === activeSession.userId || m.uid === activeSession.userId)) ||
        (activeSession?.username &&
          m.username &&
          normalizeEnglishUsername(m.username) === normalizeEnglishUsername(activeSession.username)) ||
        m.name.trim().toLowerCase() === userInfo.name.trim().toLowerCase() ||
        (m.email && m.email.toLowerCase() === userInfo.identifier.toLowerCase()) ||
        (m.phone && m.phone === userInfo.identifier))
  );

  if (existingIdx >= 0) {
    const nextMembers = [...allMembers];
    nextMembers[existingIdx] = {
      ...nextMembers[existingIdx],
      ...(activeSession?.userId ? { userId: activeSession.userId, uid: activeSession.userId } : {}),
      ...(activeSession?.username ? { username: activeSession.username } : {}),
      isCurrentUser: true,
    };
    setStored(STORAGE_KEYS.MEMBERS, nextMembers);
  } else {
    const newMember: FamilyMember = {
      id: `mem_${Date.now()}`,
      homeId: invite.homeId,
      ...(activeSession?.userId ? { userId: activeSession.userId, uid: activeSession.userId } : {}),
      ...(activeSession?.username ? { username: activeSession.username } : {}),
      name: userInfo.name,
      relation: invite.relation || 'عضو خانواده',
      role: invite.role,
      email: userInfo.identifier.includes('@') ? userInfo.identifier : '',
      phone: !userInfo.identifier.includes('@') ? userInfo.identifier : '',
      avatar: '👨‍💻',
      joinedDate: getTodayPersian().str,
      isCurrentUser: true,
    };
    setStored(STORAGE_KEYS.MEMBERS, [...allMembers, newMember]);
  }

  // Increment local redeemed counter
  const allInvites = getStored<InviteToken[]>(STORAGE_KEYS.INVITES, []);
  if (allInvites.some((i) => i.code === invite!.code)) {
    setStored(
      STORAGE_KEYS.INVITES,
      allInvites.map((i) =>
        i.code === invite!.code ? { ...i, redeemedCount: i.redeemedCount + 1 } : i
      )
    );
  }

  setActiveHomeId(invite.homeId);

  addNotification({
    homeId: invite.homeId,
    title: `عضویت جدید از طریق دعوت‌نامه`,
    message: `«${userInfo.name}» با کد دعوت ${invite.code} به پنل «${invite.homeName}» پیوست.`,
    targetMemberName: invite.createdByName,
    type: 'system',
  });

  if (activeSession?.token) {
    void pushServerSyncBundle(activeSession.token, { allowInCloudMode: true });
  }

  return invite;
};

/* --- FULL JSON BACKUP & RESTORE --- */

export interface HomeYarBackupData {
  homes: Home[];
  members: FamilyMember[];
  assets: Asset[];
  maintenance: MaintenanceIssue[];
  schedules: PeriodicMaintenanceSchedule[];
  transactions: FinancialTransaction[];
  budgets: MonthlyBudget[];
  documents: DocumentItem[];
  shopping: ShoppingItem[];
  warehouses: Warehouse[];
  inventory: InventoryItem[];
  utilities: UtilityService[];
  recurringTemplates?: RecurringTemplate[];
  serviceTypes: CustomServiceType[];
  tasks: TaskItem[];
  reminders: ReminderItem[];
  calendarNotes: CalendarNote[];
  installments: InstallmentPlan[];
  vehicles: Vehicle[];
  vehicleLogs: VehicleServiceLog[];
  bankCards: BankCard[];
  notifications: AppNotification[];
  invites: InviteToken[];
  settings: {
    language: AppLanguage;
    theme: PanelTheme;
    themeMode: ThemeMode;
    customTheme: CustomThemeOverrides;
    notificationSettings: NotificationSettings;
    categoryColors: CategoryColorMap;
    bankNames: string[];
    taskCategories: string[];
    rooms: string[];
  };
  assistantChats?: Record<string, any[]>;
}

export interface HomeYarBackupPayload {
  app: 'HomeYar';
  schemaVersion: 2;
  exportedAt: string;
  exportedBy?: string;
  activeHomeId: string;
  homesCount: number;
  recordsCount: number;
  data: HomeYarBackupData;
}

export interface BackupPreviewSummary {
  valid: boolean;
  error?: string;
  payload?: HomeYarBackupPayload;
  exportedAt?: string;
  exportedBy?: string;
  homesCount: number;
  recordsCount: number;
  homeNames: string[];
}

const countBackupRecords = (d: HomeYarBackupData): number =>
  (d.members?.length || 0) +
  (d.assets?.length || 0) +
  (d.maintenance?.length || 0) +
  (d.schedules?.length || 0) +
  (d.transactions?.length || 0) +
  (d.budgets?.length || 0) +
  (d.documents?.length || 0) +
  (d.shopping?.length || 0) +
  (d.warehouses?.length || 0) +
  (d.inventory?.length || 0) +
  (d.utilities?.length || 0) +
  (d.recurringTemplates?.length || 0) +
  (d.tasks?.length || 0) +
  (d.reminders?.length || 0) +
  (d.calendarNotes?.length || 0) +
  (d.installments?.length || 0) +
  (d.vehicles?.length || 0) +
  (d.vehicleLogs?.length || 0) +
  (d.bankCards?.length || 0);

export const exportFullBackupPayload = (): HomeYarBackupPayload => {
  const session = getAuthSession();
  const visibleHomes = session ? getHomesForSession(session) : getHomes();
  const allowedHomeIds = new Set(visibleHomes.map((h) => h.id));
  const filterByHomes = <T extends { homeId?: string }>(items: T[]): T[] =>
    allowedHomeIds.size > 0
      ? items.filter((item) => item?.homeId && allowedHomeIds.has(item.homeId))
      : items;

  const allCategoryColors = getStored<CategoryColorMap>(STORAGE_KEYS.CATEGORY_COLORS, {});
  const scopedCategoryColors: CategoryColorMap = {};
  Object.keys(allCategoryColors).forEach((hId) => {
    if (allowedHomeIds.size === 0 || allowedHomeIds.has(hId)) {
      scopedCategoryColors[hId] = allCategoryColors[hId];
    }
  });

  const assistantChats: Record<string, any[]> = {};
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith('homeyar_assistant_chat_')) {
        const homeId = key.replace('homeyar_assistant_chat_', '');
        if (allowedHomeIds.size === 0 || allowedHomeIds.has(homeId)) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              assistantChats[homeId] = parsed.slice(-30);
            }
          }
        }
      }
    }
  } catch {
    // Ignore optional chat export error
  }

  const data: HomeYarBackupData = {
    homes: visibleHomes,
    members: filterByHomes(getStored<FamilyMember[]>(STORAGE_KEYS.MEMBERS, [])),
    assets: filterByHomes(getStored<Asset[]>(STORAGE_KEYS.ASSETS, [])),
    maintenance: filterByHomes(getStored<MaintenanceIssue[]>(STORAGE_KEYS.MAINTENANCE, [])),
    schedules: filterByHomes(getStored<PeriodicMaintenanceSchedule[]>(STORAGE_KEYS.SCHEDULES, [])),
    transactions: filterByHomes(getStored<FinancialTransaction[]>(STORAGE_KEYS.TRANSACTIONS, [])),
    budgets: filterByHomes(getStored<MonthlyBudget[]>(STORAGE_KEYS.BUDGETS, [])),
    documents: filterByHomes(getStored<DocumentItem[]>(STORAGE_KEYS.DOCUMENTS, [])),
    shopping: filterByHomes(getStored<ShoppingItem[]>(STORAGE_KEYS.SHOPPING, [])),
    warehouses: filterByHomes(getStored<Warehouse[]>(STORAGE_KEYS.WAREHOUSES, [])),
    inventory: filterByHomes(getStored<InventoryItem[]>(STORAGE_KEYS.INVENTORY, [])),
    utilities: filterByHomes(getStored<UtilityService[]>(STORAGE_KEYS.UTILITIES, [])),
    recurringTemplates: filterByHomes(getStored<RecurringTemplate[]>(STORAGE_KEYS.RECURRING_TEMPLATES, [])),
    serviceTypes: getStored<CustomServiceType[]>(STORAGE_KEYS.SERVICE_TYPES, DEFAULT_SERVICE_TYPES).filter(
      (s) => s.homeId === 'all' || allowedHomeIds.size === 0 || allowedHomeIds.has(s.homeId)
    ),
    tasks: filterByHomes(getStored<TaskItem[]>(STORAGE_KEYS.TASKS, [])),
    reminders: filterByHomes(getStored<ReminderItem[]>(STORAGE_KEYS.REMINDERS, [])),
    calendarNotes: filterByHomes(getStored<CalendarNote[]>(STORAGE_KEYS.CALENDAR_NOTES, [])),
    installments: filterByHomes(getStored<InstallmentPlan[]>(STORAGE_KEYS.INSTALLMENTS, [])),
    vehicles: filterByHomes(getStored<Vehicle[]>(STORAGE_KEYS.VEHICLES, [])),
    vehicleLogs: filterByHomes(getStored<VehicleServiceLog[]>(STORAGE_KEYS.VEHICLE_LOGS, [])),
    bankCards: filterByHomes(getStored<BankCard[]>(STORAGE_KEYS.BANK_CARDS, [])),
    notifications: filterByHomes(getStored<AppNotification[]>(STORAGE_KEYS.NOTIFICATIONS, [])),
    invites: filterByHomes(getStored<InviteToken[]>(STORAGE_KEYS.INVITES, [])),
    settings: {
      language: getAppLanguage(),
      theme: getAppTheme(),
      themeMode: getAppThemeMode(),
      customTheme: getCustomThemeOverrides(),
      notificationSettings: getNotificationSettings(),
      categoryColors: scopedCategoryColors,
      bankNames: getStored<string[]>(STORAGE_KEYS.BANK_NAMES, DEFAULT_BANK_NAMES),
      taskCategories: getStored<string[]>(STORAGE_KEYS.TASK_CATEGORIES, DEFAULT_TASK_CATEGORIES),
      rooms: getStored<string[]>(STORAGE_KEYS.ROOMS, DEFAULT_ROOMS),
    },
    assistantChats,
  };

  return {
    app: 'HomeYar',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    exportedBy: session?.name || session?.identifier || undefined,
    activeHomeId: getActiveHomeId() || visibleHomes[0]?.id || '',
    homesCount: visibleHomes.length,
    recordsCount: countBackupRecords(data),
    data,
  };
};

export const downloadHomeYarBackupFile = (): {
  homesCount: number;
  recordsCount: number;
  fileName: string;
} => {
  const payload = exportFullBackupPayload();
  const datePart = new Date().toISOString().slice(0, 10);
  const fileName = `HomeYar-Backup-${datePart}.json`;
  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return {
    homesCount: payload.homesCount,
    recordsCount: payload.recordsCount,
    fileName,
  };
};

export const parseAndValidateBackup = (rawJson: string): BackupPreviewSummary => {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return {
        valid: false,
        error: 'ساختار فایل JSON معتبر نیست.',
        homesCount: 0,
        recordsCount: 0,
        homeNames: [],
      };
    }
    if (parsed.app !== 'HomeYar' || !parsed.data || typeof parsed.data !== 'object') {
      return {
        valid: false,
        error: 'این فایل متعلق به پشتیبان خانه‌یار (HomeYar) نیست.',
        homesCount: 0,
        recordsCount: 0,
        homeNames: [],
      };
    }
    const homes = Array.isArray(parsed.data.homes) ? parsed.data.homes : null;
    if (!homes || homes.length === 0) {
      return {
        valid: false,
        error: 'در فایل پشتیبان هیچ خانه یا اقامتگاهی ثبت نشده است.',
        homesCount: 0,
        recordsCount: 0,
        homeNames: [],
      };
    }

    const dataObj = parsed.data as HomeYarBackupData;
    const recordsCount = countBackupRecords(dataObj);
    const homeNames = homes
      .map((h: any) => String(h?.name || '').trim())
      .filter(Boolean)
      .slice(0, 4);

    return {
      valid: true,
      payload: parsed as HomeYarBackupPayload,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
      exportedBy: typeof parsed.exportedBy === 'string' ? parsed.exportedBy : undefined,
      homesCount: homes.length,
      recordsCount,
      homeNames,
    };
  } catch {
    return {
      valid: false,
      error: 'خواندن فایل با خطا مواجه شد؛ لطفاً یک فایل پشتیبان JSON معتبر انتخاب کنید.',
      homesCount: 0,
      recordsCount: 0,
      homeNames: [],
    };
  }
};

export const restoreFullBackup = (
  payload: HomeYarBackupPayload
): { homesCount: number; recordsCount: number } => {
  const data = payload.data;
  const session = getAuthSession();
  const safeArr = <T>(val: unknown): T[] => (Array.isArray(val) ? (val as T[]) : []);

  let restoredHomes = safeArr<Home>(data.homes);
  let restoredMembers = safeArr<FamilyMember>(data.members);

  // Remap restored owner homes to active session if none currently match active userId
  if (session) {
    const alreadyMatchesUser = restoredHomes.some((h) => {
      if (h.ownerId === session.userId) return true;
      const cloudUids = (h as Home & { memberUids?: string[] }).memberUids;
      return Array.isArray(cloudUids) && cloudUids.includes(session.userId);
    });

    if (!alreadyMatchesUser) {
      restoredHomes = restoredHomes.map((h) => {
        const existingUids = (h as Home & { memberUids?: string[] }).memberUids;
        const nextUids = Array.isArray(existingUids)
          ? Array.from(new Set([...existingUids, session.userId]))
          : [session.userId];
        return {
          ...h,
          ownerId: h.userRole === 'owner' || !h.ownerId ? session.userId : h.ownerId,
          memberUids: nextUids,
        } as Home;
      });

      const sessionIdentifier = (session.identifier || '').trim();
      restoredHomes.forEach((h) => {
        const hasMember = restoredMembers.some(
          (m) =>
            m.homeId === h.id &&
            ((m as FamilyMember & { userId?: string }).userId === session.userId ||
              m.isCurrentUser ||
              (sessionIdentifier &&
                (m.email?.toLowerCase() === sessionIdentifier.toLowerCase() ||
                  m.phone === sessionIdentifier)))
        );
        if (hasMember) {
          restoredMembers = restoredMembers.map((m) =>
            m.homeId === h.id && m.isCurrentUser
              ? ({ ...m, userId: session.userId, uid: session.userId } as FamilyMember)
              : m
          );
        } else {
          restoredMembers.unshift({
            id: `member_restored_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            homeId: h.id,
            name: session.name,
            relation: session.language === 'en' ? 'Home Owner' : 'مالک و مدیر خانه',
            role: h.userRole || 'owner',
            email: sessionIdentifier.includes('@') ? sessionIdentifier : '',
            phone: !sessionIdentifier.includes('@') ? sessionIdentifier : '',
            avatar: '👩‍💼',
            joinedDate: getTodayPersian().str,
            isCurrentUser: true,
          });
        }
      });
    }
  }

  const nextActiveHomeId =
    restoredHomes.find((h) => h.id === payload.activeHomeId)?.id || restoredHomes[0]?.id || '';

  isSeedingStorage = true;
  try {
    localStorage.setItem(STORAGE_KEYS.WIPED_FLAG, 'true');
    localStorage.setItem('homeyar_purged_demo_v2', 'true');

    setStored(STORAGE_KEYS.HOMES, restoredHomes);
    setStored(STORAGE_KEYS.ACTIVE_HOME_ID, nextActiveHomeId);
    setStored(STORAGE_KEYS.MEMBERS, restoredMembers);
    setStored(STORAGE_KEYS.ASSETS, safeArr<Asset>(data.assets));
    setStored(STORAGE_KEYS.MAINTENANCE, safeArr<MaintenanceIssue>(data.maintenance));
    setStored(STORAGE_KEYS.SCHEDULES, safeArr<PeriodicMaintenanceSchedule>(data.schedules));
    setStored(STORAGE_KEYS.TRANSACTIONS, safeArr<FinancialTransaction>(data.transactions));
    setStored(STORAGE_KEYS.BUDGETS, safeArr<MonthlyBudget>(data.budgets));
    setStored(STORAGE_KEYS.DOCUMENTS, safeArr<DocumentItem>(data.documents));
    setStored(STORAGE_KEYS.SHOPPING, safeArr<ShoppingItem>(data.shopping));
    setStored(STORAGE_KEYS.WAREHOUSES, safeArr<Warehouse>(data.warehouses));
    setStored(STORAGE_KEYS.INVENTORY, safeArr<InventoryItem>(data.inventory));
    setStored(STORAGE_KEYS.UTILITIES, safeArr<UtilityService>(data.utilities));
    setStored(STORAGE_KEYS.RECURRING_TEMPLATES, safeArr<RecurringTemplate>(data.recurringTemplates));
    setStored(
      STORAGE_KEYS.SERVICE_TYPES,
      Array.isArray(data.serviceTypes) && data.serviceTypes.length > 0
        ? data.serviceTypes
        : DEFAULT_SERVICE_TYPES
    );
    setStored(STORAGE_KEYS.TASKS, safeArr<TaskItem>(data.tasks));
    setStored(STORAGE_KEYS.REMINDERS, safeArr<ReminderItem>(data.reminders));
    setStored(STORAGE_KEYS.CALENDAR_NOTES, safeArr<CalendarNote>(data.calendarNotes));
    setStored(STORAGE_KEYS.INSTALLMENTS, safeArr<InstallmentPlan>(data.installments));
    setStored(STORAGE_KEYS.VEHICLES, safeArr<Vehicle>(data.vehicles));
    setStored(STORAGE_KEYS.VEHICLE_LOGS, safeArr<VehicleServiceLog>(data.vehicleLogs));
    setStored(STORAGE_KEYS.BANK_CARDS, safeArr<BankCard>(data.bankCards));
    setStored(STORAGE_KEYS.NOTIFICATIONS, safeArr<AppNotification>(data.notifications));
    setStored(STORAGE_KEYS.INVITES, safeArr<InviteToken>(data.invites));

    if (data.settings) {
      if (data.settings.language === 'fa' || data.settings.language === 'en') {
        setStored(STORAGE_KEYS.LANGUAGE, data.settings.language);
      }
      if (data.settings.theme) {
        setStored(STORAGE_KEYS.THEME, normalizePanelTheme(data.settings.theme));
      }
      if (data.settings.themeMode) {
        setStored(STORAGE_KEYS.THEME_MODE, normalizeThemeMode(data.settings.themeMode));
      }
      if (data.settings.customTheme && typeof data.settings.customTheme === 'object') {
        setStored(STORAGE_KEYS.CUSTOM_THEME, data.settings.customTheme);
      }
      if (data.settings.notificationSettings) {
        setStored(STORAGE_KEYS.NOTIFICATION_SETTINGS, data.settings.notificationSettings);
      }
      if (data.settings.categoryColors && typeof data.settings.categoryColors === 'object') {
        setStored(STORAGE_KEYS.CATEGORY_COLORS, data.settings.categoryColors);
      }
      if (Array.isArray(data.settings.bankNames) && data.settings.bankNames.length > 0) {
        setStored(STORAGE_KEYS.BANK_NAMES, data.settings.bankNames);
      }
      if (Array.isArray(data.settings.taskCategories) && data.settings.taskCategories.length > 0) {
        setStored(STORAGE_KEYS.TASK_CATEGORIES, data.settings.taskCategories);
      }
      if (Array.isArray(data.settings.rooms) && data.settings.rooms.length > 0) {
        setStored(STORAGE_KEYS.ROOMS, data.settings.rooms);
      }
    }

    if (data.assistantChats && typeof data.assistantChats === 'object') {
      Object.entries(data.assistantChats).forEach(([homeId, chatList]) => {
        if (homeId && Array.isArray(chatList)) {
          try {
            localStorage.setItem(`homeyar_assistant_chat_${homeId}`, JSON.stringify(chatList));
          } catch {
            // Ignore optional chat restore quota errors
          }
        }
      });
    }
  } finally {
    isSeedingStorage = false;
    mirrorSnapshotToServiceWorker();
    notifyListeners();
  }

  void cloudActionHooks.onRestoreCloudBackup?.();

  return {
    homesCount: restoredHomes.length,
    recordsCount: countBackupRecords(data),
  };
};


