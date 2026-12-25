/**
 * Persistent Local-First Device Vault (`IndexedDB` + synchronous `localStorage` sync manifest mirror).
 * Keeps full portal & HR datasets cached on the user's phone/PC across sessions so reloads
 * only check lightweight metadata timestamps and download strictly changed keys/rows.
 */

const VAULT_DB_NAME = 'paintking_offline_vault_v1';
const VAULT_DB_VERSION = 1;
const STORE_KV = 'kv_data';
const STORE_MANIFEST = 'sync_manifest';
const MANIFEST_LS_KEY = 'pk_sync_manifest_v1';
const HR_CURSORS_LS_KEY = 'pk_hr_sync_cursors_v1';

export interface SyncManifestEntry {
  updatedAt: string;
  cachedAt: number;
}

export interface HrSyncCursors {
  employeesUpdatedAt?: string;
  descriptorsUpdatedAt?: string;
  attendanceLastSyncAt?: string;
  attendanceLastIdsSyncedAt?: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memoryKvCache = new Map<string, unknown>();

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise(resolve => {
    try {
      const req = indexedDB.open(VAULT_DB_NAME, VAULT_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
        if (!db.objectStoreNames.contains(STORE_MANIFEST)) {
          db.createObjectStore(STORE_MANIFEST);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export function readSyncManifestSync(): Record<string, string> {
  try {
    const raw = localStorage.getItem(MANIFEST_LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function writeSyncManifestSync(manifest: Record<string, string>): void {
  try {
    localStorage.setItem(MANIFEST_LS_KEY, JSON.stringify(manifest));
  } catch {
    // ignore storage quota errors
  }
}

export function updateSyncManifestBatchSync(updates: Record<string, string>): void {
  if (!updates || Object.keys(updates).length === 0) return;
  const curr = readSyncManifestSync();
  let changed = false;
  for (const [k, v] of Object.entries(updates)) {
    if (typeof v === 'string' && v && curr[k] !== v) {
      curr[k] = v;
      changed = true;
    }
  }
  if (changed) {
    writeSyncManifestSync(curr);
  }
}

export function readHrCursorsSync(): HrSyncCursors {
  try {
    const raw = localStorage.getItem(HR_CURSORS_LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as HrSyncCursors;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function updateHrCursorsSync(patch: Partial<HrSyncCursors>): HrSyncCursors {
  const next = { ...readHrCursorsSync(), ...patch };
  try {
    localStorage.setItem(HR_CURSORS_LS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function readVaultAllKv(): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  const db = await openVaultDb();
  if (!db) {
    memoryKvCache.forEach((v, k) => {
      out[k] = v;
    });
    return out;
  }

  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          if (typeof cursor.key === 'string') {
            out[cursor.key] = cursor.value;
            memoryKvCache.set(cursor.key, cursor.value);
          }
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => resolve(out);
    } catch {
      resolve(out);
    }
  });
}

export async function readVaultKey<T>(key: string): Promise<T | null> {
  if (memoryKvCache.has(key)) {
    return memoryKvCache.get(key) as T;
  }
  const db = await openVaultDb();
  if (!db) return null;

  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => {
        const val = req.result as T | undefined;
        if (val !== undefined) {
          memoryKvCache.set(key, val);
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeVaultKey(key: string, data: unknown, updatedAt?: string): Promise<void> {
  memoryKvCache.set(key, data);
  if (updatedAt) {
    updateSyncManifestBatchSync({ [key]: updatedAt });
  }
  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>(resolve => {
    try {
      const stores = updatedAt ? [STORE_KV, STORE_MANIFEST] : [STORE_KV];
      const tx = db.transaction(stores, 'readwrite');
      tx.objectStore(STORE_KV).put(data, key);
      if (updatedAt) {
        const entry: SyncManifestEntry = { updatedAt, cachedAt: Date.now() };
        tx.objectStore(STORE_MANIFEST).put(entry, key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function writeVaultEntries(
  entries: Record<string, unknown>,
  updatedAtMap?: Record<string, string>
): Promise<void> {
  const keys = Object.keys(entries);
  if (keys.length === 0) return;

  for (const k of keys) {
    memoryKvCache.set(k, entries[k]);
  }
  if (updatedAtMap) {
    updateSyncManifestBatchSync(updatedAtMap);
  }

  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>(resolve => {
    try {
      const hasTs = Boolean(updatedAtMap && Object.keys(updatedAtMap).length > 0);
      const tx = db.transaction(hasTs ? [STORE_KV, STORE_MANIFEST] : [STORE_KV], 'readwrite');
      const kvStore = tx.objectStore(STORE_KV);
      const manStore = hasTs ? tx.objectStore(STORE_MANIFEST) : null;
      const now = Date.now();

      for (const k of keys) {
        kvStore.put(entries[k], k);
        const ts = updatedAtMap?.[k];
        if (manStore && ts) {
          const entry: SyncManifestEntry = { updatedAt: ts, cachedAt: now };
          manStore.put(entry, k);
        }
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearVaultForResync(): Promise<void> {
  memoryKvCache.clear();
  try {
    localStorage.removeItem(MANIFEST_LS_KEY);
    localStorage.removeItem(HR_CURSORS_LS_KEY);
  } catch {
    // ignore
  }
  const db = await openVaultDb();
  if (!db) return;

  await new Promise<void>(resolve => {
    try {
      const tx = db.transaction([STORE_KV, STORE_MANIFEST], 'readwrite');
      tx.objectStore(STORE_KV).clear();
      tx.objectStore(STORE_MANIFEST).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}
