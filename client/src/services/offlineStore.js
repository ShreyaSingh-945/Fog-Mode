const DB_NAME = 'fogmode-offline-db';
const DB_VERSION = 1;
const STORE_BUNDLES = 'bundles';
const STORE_SNAPSHOTS = 'snapshots';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BUNDLES)) {
        db.createObjectStore(STORE_BUNDLES, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putRecord(storeName, value) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

async function getRecord(storeName, key) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveOfflineBundle(journeyId, bundle) {
  if (!journeyId || !bundle) return false;
  const saved = await putRecord(STORE_BUNDLES, {
    key: String(journeyId),
    bundle,
    savedAt: bundle.syncedAt || new Date().toISOString(),
  });
  await putRecord(STORE_BUNDLES, {
    key: 'latest',
    bundle,
    savedAt: bundle.syncedAt || new Date().toISOString(),
  });
  return saved;
}

export async function loadOfflineBundle(journeyId) {
  if (journeyId) {
    const specific = await getRecord(STORE_BUNDLES, String(journeyId));
    if (specific?.bundle) return specific.bundle;
  }
  const latest = await getRecord(STORE_BUNDLES, 'latest');
  return latest?.bundle || null;
}

export async function saveDashboardSnapshot(snapshot) {
  return putRecord(STORE_SNAPSHOTS, {
    key: 'dashboard',
    ...snapshot,
    savedAt: new Date().toISOString(),
  });
}

export async function loadDashboardSnapshot() {
  return getRecord(STORE_SNAPSHOTS, 'dashboard');
}

export function formatSyncedAgo(isoTimestamp) {
  if (!isoTimestamp) return 'not synced';
  const diffMs = Date.now() - new Date(isoTimestamp).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) return 'just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}
