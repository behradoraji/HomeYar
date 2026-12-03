export type SyncStatus = 'pending' | 'synced';

export interface SyncQueueItem {
  id: string;
  key: string;
  entity: string;
  action: 'save' | 'update' | 'delete';
  label: string;
  createdAt: string;
  createdAtFa: string;
  status: SyncStatus;
  syncedAt?: string;
}

export interface OfflineSyncSnapshot {
  isOnline: boolean;
  isSimulatedOffline: boolean;
  swRegistered: boolean;
  swControlling: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  queue: SyncQueueItem[];
  pendingCount: number;
}

const SYNC_QUEUE_KEY = 'homeyar_sync_queue';
const LAST_SYNC_KEY = 'homeyar_last_sync_at';
const SIMULATED_OFFLINE_KEY = 'homeyar_simulated_offline';

type SyncListener = () => void;
const syncListeners: Set<SyncListener> = new Set();

let swRegistered = false;
let swControlling = false;
let isSyncing = false;
let initialized = false;

const ENTITY_LABELS: Record<string, string> = {
  homeyar_homes: 'اطلاعات خانه',
  homeyar_members: 'اعضای خانواده',
  homeyar_assets: 'لوازم و دارایی‌ها',
  homeyar_maintenance: 'تعمیرات و نگهداری',
  homeyar_schedules: 'سرویس‌های دوره‌ای',
  homeyar_transactions: 'تراکنش‌های مالی',
  homeyar_budgets: 'بودجه ماهانه',
  homeyar_documents: 'اسناد و مدارک',
  homeyar_shopping: 'فهرست خرید',
  homeyar_inventory: 'موجودی انبارک',
  homeyar_utilities: 'قبوض و خدمات',
  homeyar_tasks: 'وظایف خانواده',
  homeyar_reminders: 'یادآورها و سررسیدها',
  homeyar_bank_cards: 'کارت‌های بانکی',
  homeyar_bank_names: 'بانک‌ها',
  homeyar_task_categories: 'دسته‌بندی وظایف',
  homeyar_rooms: 'فضاهای خانه',
  homeyar_service_types: 'انواع خدمات',
};

function notifySyncListeners() {
  syncListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribeToSyncState(listener: SyncListener) {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

export function getSyncQueue(): SyncQueueItem[] {
  try {
    const raw = localStorage.getItem(SYNC_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveSyncQueue(queue: SyncQueueItem[]) {
  try {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue.slice(0, 60)));
    postToServiceWorker({ type: 'REPLACE_QUEUE', payload: queue.slice(0, 60) });
    notifySyncListeners();
  } catch {
    // Ignore quota errors
  }
}

export function getSimulatedOffline(): boolean {
  try {
    return localStorage.getItem(SIMULATED_OFFLINE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSimulatedOffline(enabled: boolean) {
  try {
    localStorage.setItem(SIMULATED_OFFLINE_KEY, enabled ? 'true' : 'false');
    notifySyncListeners();
    if (!enabled && typeof navigator !== 'undefined' && navigator.onLine) {
      void syncPendingQueueNow();
    }
  } catch {
    // Ignore
  }
}

export function isEffectivelyOnline(): boolean {
  const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  return browserOnline && !getSimulatedOffline();
}

function postToServiceWorker(message: { type: string; payload?: unknown }) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const controller = navigator.serviceWorker.controller;
  if (controller) {
    controller.postMessage(message);
  } else {
    navigator.serviceWorker.ready
      .then((reg) => {
        reg.active?.postMessage(message);
      })
      .catch(() => {});
  }
}

export function mirrorSnapshotToServiceWorker() {
  try {
    const snapshot: Record<string, unknown> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('homeyar_') && k !== SYNC_QUEUE_KEY) {
        try {
          snapshot[k] = JSON.parse(localStorage.getItem(k) || 'null');
        } catch {
          snapshot[k] = localStorage.getItem(k);
        }
      }
    }
    postToServiceWorker({ type: 'SAVE_SNAPSHOT', payload: snapshot });
  } catch {
    // Ignore
  }
}

export function enqueueStorageChange(
  storageKey: string,
  action: SyncQueueItem['action'] = 'update',
  customLabel?: string
) {
  const entity = ENTITY_LABELS[storageKey] || storageKey;
  const now = new Date();
  const item: SyncQueueItem = {
    id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    key: storageKey,
    entity,
    action,
    label: customLabel || `به‌روزرسانی ${entity}`,
    createdAt: now.toISOString(),
    createdAtFa: now.toLocaleTimeString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    status: 'pending',
  };

  const currentQueue = getSyncQueue();
  const nextQueue = [item, ...currentQueue].slice(0, 60);
  try {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(nextQueue));
  } catch {
    // Ignore
  }

  postToServiceWorker({ type: 'ENQUEUE_MUTATION', payload: item });
  mirrorSnapshotToServiceWorker();
  notifySyncListeners();

  // If online, attempt automatic sync shortly after batching local edits
  if (isEffectivelyOnline()) {
    window.setTimeout(() => {
      if (isEffectivelyOnline()) {
        void syncPendingQueueNow();
      }
    }, 350);
  }
}

export async function syncPendingQueueNow(): Promise<{ syncedCount: number; ok: boolean }> {
  if (!isEffectivelyOnline() || isSyncing) {
    return { syncedCount: 0, ok: false };
  }

  const queue = getSyncQueue();
  const pending = queue.filter((q) => q.status === 'pending');
  if (pending.length === 0) {
    return { syncedCount: 0, ok: true };
  }

  isSyncing = true;
  notifySyncListeners();

  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: pending }),
    });

    if (!res.ok) {
      throw new Error(`Sync failed: ${res.status}`);
    }

    const syncedAtFa = new Date().toLocaleTimeString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const pendingIds = new Set(pending.map((p) => p.id));
    const updatedQueue: SyncQueueItem[] = getSyncQueue().map((item) =>
      pendingIds.has(item.id) ? { ...item, status: 'synced', syncedAt: syncedAtFa } : item
    );

    localStorage.setItem(LAST_SYNC_KEY, syncedAtFa);
    saveSyncQueue(updatedQueue);
    mirrorSnapshotToServiceWorker();
    isSyncing = false;
    notifySyncListeners();
    return { syncedCount: pending.length, ok: true };
  } catch {
    // Keep items pending and register SW background sync if available
    postToServiceWorker({ type: 'FLUSH_SYNC_QUEUE' });
    isSyncing = false;
    notifySyncListeners();
    return { syncedCount: 0, ok: false };
  }
}

export function clearSyncedQueueHistory() {
  const remaining = getSyncQueue().filter((item) => item.status === 'pending');
  saveSyncQueue(remaining);
}

export function getOfflineSyncSnapshot(): OfflineSyncSnapshot {
  const queue = getSyncQueue();
  const pendingCount = queue.filter((q) => q.status === 'pending').length;
  let lastSyncedAt: string | null = null;
  try {
    lastSyncedAt = localStorage.getItem(LAST_SYNC_KEY);
  } catch {
    lastSyncedAt = null;
  }

  return {
    isOnline: isEffectivelyOnline(),
    isSimulatedOffline: getSimulatedOffline(),
    swRegistered,
    swControlling:
      swControlling ||
      (typeof navigator !== 'undefined' &&
        'serviceWorker' in navigator &&
        Boolean(navigator.serviceWorker.controller)),
    isSyncing,
    lastSyncedAt,
    queue,
    pendingCount,
  };
}

export function initOfflineSyncEngine() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const handleOnline = () => {
    notifySyncListeners();
    if (!getSimulatedOffline()) {
      void syncPendingQueueNow();
    }
  };

  const handleOffline = () => {
    notifySyncListeners();
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      swControlling = Boolean(navigator.serviceWorker.controller);
      mirrorSnapshotToServiceWorker();
      notifySyncListeners();
    });

    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event.data || {};
      if (data.type === 'SYNC_QUEUE_FLUSHED' && Array.isArray(data.syncedIds)) {
        const syncedSet = new Set<string>(data.syncedIds);
        const syncedAtFa = new Date().toLocaleTimeString('fa-IR', {
          hour: '2-digit',
          minute: '2-digit',
        });
        const updatedQueue: SyncQueueItem[] = getSyncQueue().map((item) =>
          syncedSet.has(item.id) ? { ...item, status: 'synced', syncedAt: syncedAtFa } : item
        );
        localStorage.setItem(LAST_SYNC_KEY, syncedAtFa);
        try {
          localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(updatedQueue));
        } catch {
          // Ignore
        }
        notifySyncListeners();
      }
    });

    // Dynamic import of VitePWA registration helper so SSR/non-browser imports never break
    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        registerSW({
          immediate: true,
          onRegisteredSW(_swUrl, registration) {
            swRegistered = Boolean(registration);
            swControlling = Boolean(navigator.serviceWorker.controller);
            mirrorSnapshotToServiceWorker();
            notifySyncListeners();
          },
          onOfflineReady() {
            swRegistered = true;
            mirrorSnapshotToServiceWorker();
            notifySyncListeners();
          },
        });
      })
      .catch(() => {
        // Fallback manual SW check if virtual module unavailable
      });
  }
}
