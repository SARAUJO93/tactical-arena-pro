export interface PersistenceEnvelope {
  version: 1;
  savedAt: number;
  payload: string;
}

const DB_NAME = 'tactical-arena-persistence';
const STORE_NAME = 'snapshots';
const CURRENT_KEY = 'current';
export const PERSISTENCE_STORE_VERSION = 1;

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

export async function writeIndexedDbSnapshot(payload: string): Promise<boolean> {
  const database = await openDatabase();
  if (!database) return false;
  return new Promise((resolve) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const envelope: PersistenceEnvelope = {
      version: 1,
      savedAt: Date.now(),
      payload,
    };
    const request = store.put(envelope, CURRENT_KEY);
    transaction.oncomplete = () => {
      database.close();
      resolve(true);
    };
    transaction.onerror = transaction.onabort = () => {
      database.close();
      resolve(false);
    };
    void request;
  });
}

export async function readIndexedDbSnapshot(): Promise<PersistenceEnvelope | null> {
  const database = await openDatabase();
  if (!database) return null;
  return new Promise((resolve) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(CURRENT_KEY);
    request.onsuccess = () => {
      const value = request.result as unknown;
      if (
        typeof value === 'object'
        && value !== null
        && (value as PersistenceEnvelope).version === 1
        && typeof (value as PersistenceEnvelope).payload === 'string'
      ) {
        resolve(value as PersistenceEnvelope);
      } else {
        resolve(null);
      }
    };
    request.onerror = () => resolve(null);
    transaction.oncomplete = () => database.close();
  });
}
