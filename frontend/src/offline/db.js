/**
 * IndexedDB access (frontend-architecture.md section 8.4), via the small `idb` wrapper.
 * Stores:
 *   data   - cached app data, keyed by a caller-chosen key
 *   outbox - queued offline writes, keyed by id (also the idempotency key)
 */
import { openDB } from 'idb';

const DB_NAME = 'contractor-invoicing';
const DB_VERSION = 1;

let dbPromise = null;

export function getDb() {
    if (!dbPromise) {
        dbPromise = openDB(DB_NAME, DB_VERSION, {
            upgrade(db) {
                if (!db.objectStoreNames.contains('data')) db.createObjectStore('data');
                if (!db.objectStoreNames.contains('outbox')) {
                    const outbox = db.createObjectStore('outbox', { keyPath: 'id' });
                    outbox.createIndex('createdAt', 'createdAt');
                }
            },
        });
    }
    return dbPromise;
}

export async function getData(key) {
    return (await getDb()).get('data', key);
}

export async function setData(key, value) {
    return (await getDb()).put('data', value, key);
}

const clearListeners = new Set();

/** Called after clearAll(), so the outbox can tell its subscribers that it is empty. */
export function subscribeCleared(listener) {
    clearListeners.add(listener);
    return () => clearListeners.delete(listener);
}

/** Clears all locally stored data and queued writes (e.g. on logout). */
export async function clearAll() {
    const db = await getDb();
    await Promise.all([db.clear('data'), db.clear('outbox')]);
    for (const l of clearListeners) l();
}
