/* HomeYar Service Worker Offline Sync & Snapshot Mirror */
const DB_NAME = 'homeyar-offline-sync';
const DB_VERSION = 1;
const QUEUE_STORE = 'syncQueue';
const SNAPSHOT_STORE = 'snapshots';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith('workbox-precache'))
            .map(async (k) => {
              const cache = await caches.open(k);
              const reqs = await cache.keys();
              await Promise.all(
                reqs
                  .filter((r) => r.url.endsWith('/index.html') || r.url.endsWith('/'))
                  .map((r) => cache.delete(r))
              );
            })
        );
      }
      if (self.clients && self.clients.claim) {
        await self.clients.claim();
      }
    })()
  );
});

function openSyncDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
        db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore(storeName, value) {
  const db = await openSyncDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllFromStore(storeName) {
  const db = await openSyncDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function broadcastToClients(message) {
  const clientsList = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  clientsList.forEach((client) => {
    client.postMessage(message);
  });
}

async function flushQueueToServer() {
  const allItems = await getAllFromStore(QUEUE_STORE);
  const pendingItems = allItems.filter((item) => item.status === 'pending');

  if (pendingItems.length === 0) {
    await broadcastToClients({ type: 'SYNC_QUEUE_FLUSHED', syncedIds: [], syncedAt: new Date().toISOString() });
    return { syncedIds: [] };
  }

  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: pendingItems }),
    });

    if (!res.ok) {
      throw new Error('Sync server returned ' + res.status);
    }

    const syncedAt = new Date().toISOString();
    const syncedIds = [];
    for (const item of pendingItems) {
      await putInStore(QUEUE_STORE, { ...item, status: 'synced', syncedAt });
      syncedIds.push(item.id);
    }

    await broadcastToClients({
      type: 'SYNC_QUEUE_FLUSHED',
      syncedIds,
      syncedAt,
    });
    return { syncedIds, syncedAt };
  } catch (err) {
    await broadcastToClients({
      type: 'SYNC_QUEUE_FAILED',
      error: err && err.message ? err.message : 'Network unavailable',
    });
    throw err;
  }
}

self.addEventListener('sync', (event) => {
  if (event.tag === 'homeyar-sync-queue') {
    event.waitUntil(flushQueueToServer());
  }
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'ENQUEUE_MUTATION' && data.payload) {
    event.waitUntil(
      (async () => {
        await putInStore(QUEUE_STORE, data.payload);
        if (self.registration && 'sync' in self.registration) {
          try {
            await self.registration.sync.register('homeyar-sync-queue');
          } catch {
            // Background Sync API not supported in this browser; online listener handles fallback
          }
        }
      })()
    );
  } else if (data.type === 'SAVE_SNAPSHOT' && data.payload) {
    event.waitUntil(
      putInStore(SNAPSHOT_STORE, {
        key: 'homeyar_snapshot',
        updatedAt: new Date().toISOString(),
        data: data.payload,
      })
    );
  } else if (data.type === 'FLUSH_SYNC_QUEUE') {
    event.waitUntil(flushQueueToServer().catch(() => {}));
  } else if (data.type === 'REPLACE_QUEUE' && Array.isArray(data.payload)) {
    event.waitUntil(
      (async () => {
        const db = await openSyncDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(QUEUE_STORE, 'readwrite');
          const store = tx.objectStore(QUEUE_STORE);
          store.clear();
          for (const item of data.payload) {
            store.put(item);
          }
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
      })()
    );
  } else if (data.type === 'SHOW_SYSTEM_NOTIFICATION' && data.title) {
    event.waitUntil(
      self.registration.showNotification(String(data.title), {
        body: String(data.body || ''),
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        dir: 'rtl',
        lang: 'fa-IR',
        tag: data.tag ? String(data.tag) : undefined,
        renotify: Boolean(data.tag),
        data: data.data || {},
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  const notifData = (event.notification && event.notification.data) || {};
  event.notification.close();

  event.waitUntil(
    (async () => {
      const clientsList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      for (const client of clientsList) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({
            type: 'NOTIFICATION_CLICKED',
            module: notifData.module,
            itemId: notifData.itemId,
            itemTitle: notifData.itemTitle,
          });
          return;
        }
      }
      if (self.clients && self.clients.openWindow) {
        await self.clients.openWindow('/');
      }
    })()
  );
});
