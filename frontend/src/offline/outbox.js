/**
 * Offline write outbox (frontend-architecture.md section 8.4, frontend plan section 7 item 6). Last-write-wins.
 *
 * Interface:
 *   enqueueWrite({ method, path, body, meta }) -> queued item. `item.id` is sent as the Idempotency-Key.
 *                                                `meta` is free-form data for the UI (e.g. { kind, label, ... }).
 *   listOutbox()          -> all queued items, oldest first
 *   replayOutbox()        -> sends pending items in order. Safe to call any time; calls during a replay
 *                            make it run once more after the current one ends.
 *   retryItem(id)         -> a failed item goes back to pending, then replays
 *   discardItem(id)       -> deletes an item (its change is dropped)
 *   updateFailedItem(id, { body, meta }) -> replaces the request of a failed item (it stays failed); used to take
 *                            days out of a failed bulk change that a newer change replaced
 *   getSentResult(id)     -> the response body of an item sent by this tab, or undefined (the last 20 are kept,
 *                            in memory only), so a feature can report what the server did (e.g. skipped days)
 *   subscribeOutbox(l)    -> called after any outbox change
 *   startOutboxSync()     -> replays on start, when the device or the API comes back, after sign-in,
 *                            and every 60 s while pending items exist and the device is online
 *
 * Replay rules:
 *   - success: the item is deleted
 *   - 401: the replay stops and items stay pending; they replay after the next sign-in
 *   - other 4xx (except 408 and 429): the item is marked failed with the server message; not retried by itself
 *   - offline, 408, 429 or 5xx: the replay stops (keeps order) and tries again later
 */
import { request } from '../api/client.js';
import { getSession, subscribeSession } from '../auth/session.js';
import { getDb, subscribeCleared } from './db.js';
import { getNetworkStatus, subscribeNetworkStatus } from './network.js';

const PERIODIC_REPLAY_MS = 60 * 1000;
const SENT_RESULTS_MAX = 20;
const listeners = new Set();
const sentResults = new Map(); // item id -> response body, oldest first
let replayPromise = null;
let rerun = false;

const notify = () => {
    for (const l of listeners) l();
};

subscribeCleared(notify);

export function subscribeOutbox(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export async function enqueueWrite({ method, path, body, meta }) {
    const item = {
        id: crypto.randomUUID(),
        method,
        path,
        body: body === undefined ? null : body,
        meta: meta === undefined ? null : meta,
        createdAt: new Date().toISOString(),
        status: 'pending',
        error: null,
        errorCode: null,
    };
    await (await getDb()).put('outbox', item);
    notify();
    return item;
}

export async function listOutbox() {
    return (await getDb()).getAllFromIndex('outbox', 'createdAt');
}

const isTransient = (err) =>
    !err || err.offline || !err.status || err.status === 408 || err.status === 429 || err.status >= 500;

async function replayOnce() {
    const db = await getDb();
    const items = (await db.getAllFromIndex('outbox', 'createdAt')).filter((i) => i.status === 'pending');
    for (const item of items) {
        if (!getSession()) return; // signed out: keep everything pending until the next sign-in
        try {
            const res = await request(item.path, { method: item.method, body: item.body ?? undefined, idempotencyKey: item.id });
            keepSentResult(item.id, res ? res.data : null);
            await db.delete('outbox', item.id);
            notify();
        } catch (err) {
            if (err && err.status === 401) return; // session over: items stay pending
            if (isTransient(err)) return; // offline or server trouble: keep order, retry later
            await db.put('outbox', { ...item, status: 'failed', error: err.message, errorCode: err.code || null });
            notify();
        }
    }
}

function keepSentResult(id, data) {
    sentResults.set(id, data);
    while (sentResults.size > SENT_RESULTS_MAX) sentResults.delete(sentResults.keys().next().value);
}

export const getSentResult = (id) => sentResults.get(id);

export function replayOutbox() {
    if (replayPromise) {
        rerun = true;
        return replayPromise;
    }
    replayPromise = (async () => {
        try {
            do {
                rerun = false;
                await replayOnce();
            } while (rerun);
        } finally {
            replayPromise = null;
        }
    })();
    return replayPromise;
}

export async function retryItem(id) {
    const db = await getDb();
    const item = await db.get('outbox', id);
    if (!item) return;
    await db.put('outbox', { ...item, status: 'pending', error: null, errorCode: null });
    notify();
    await replayOutbox();
}

export async function updateFailedItem(id, { body, meta }) {
    const db = await getDb();
    const item = await db.get('outbox', id);
    if (!item || item.status !== 'failed') return;
    await db.put('outbox', { ...item, body: body === undefined ? null : body, meta: meta === undefined ? null : meta });
    notify();
}

export async function discardItem(id) {
    await (await getDb()).delete('outbox', id);
    notify();
}

let started = false;

export function startOutboxSync() {
    if (started || typeof window === 'undefined' || !('indexedDB' in window)) return;
    started = true;
    const run = () => replayOutbox().catch(() => {});

    window.addEventListener('online', run);

    // The API became reachable again (a request succeeded after a failure).
    let wasOnline = getNetworkStatus().online;
    subscribeNetworkStatus((state) => {
        if (state.online && !wasOnline) run();
        wasOnline = state.online;
    });

    // Signed in again: replay what a 401 left pending.
    let wasSignedIn = Boolean(getSession());
    subscribeSession(() => {
        const signedIn = Boolean(getSession());
        if (signedIn && !wasSignedIn) run();
        wasSignedIn = signedIn;
    });

    setInterval(async () => {
        if (!navigator.onLine || !getSession()) return;
        try {
            const items = await listOutbox();
            if (items.some((i) => i.status === 'pending')) run();
        } catch {
            // IndexedDB unavailable
        }
    }, PERIODIC_REPLAY_MS);

    run();
}
