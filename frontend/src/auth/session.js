/**
 * Session store (frontend plan section 7, item 4).
 *
 * The session lives in localStorage under `ci.session` as { token, user: { id, fullName, email }, expiresAt },
 * so a sign-in survives app restarts. The API sends it as `Authorization: Bearer <token>`.
 *
 *   getSession()        -> the session, or null when signed out or past expiresAt
 *   setSession(s)       -> async; wipes the runtime caches and IndexedDB first when a different user signs in
 *   clearSession(reason)-> drops only the token (expired or revoked): cached data and the outbox stay
 *   signOut()           -> async; clearSession(), then deletes every runtime cache and clears IndexedDB
 *   subscribeSession(l) -> called after any change; returns an unsubscribe function
 *   takeSessionEndReason() -> 'expired' once after the API rejected the token, then null
 */
import { clearAll } from '../offline/db.js';

const SESSION_KEY = 'ci.session';
const LAST_USER_KEY = 'ci.lastUserId';
const REASON_KEY = 'ci.sessionEndReason';
// Workbox's precache holds only the app shell (no user data) and must survive, so the app still opens offline.
const PRECACHE_PREFIX = 'workbox-precache';

const listeners = new Set();

const storage = {
    get(key) {
        try {
            return window.localStorage.getItem(key);
        } catch {
            return null;
        }
    },
    set(key, value) {
        try {
            window.localStorage.setItem(key, value);
        } catch {
            // Storage full or blocked: the session then lasts until the page closes.
        }
    },
    remove(key) {
        try {
            window.localStorage.removeItem(key);
        } catch {
            // ignore
        }
    },
};

function readStored() {
    const raw = typeof window === 'undefined' ? null : storage.get(SESSION_KEY);
    if (!raw) return null;
    try {
        const s = JSON.parse(raw);
        return s && typeof s.token === 'string' && s.user && s.user.id ? s : null;
    } catch {
        return null;
    }
}

let current = readStored();

const isExpired = (s) => Boolean(s && s.expiresAt && Date.parse(s.expiresAt) <= Date.now());

function notify() {
    for (const l of listeners) l();
}

if (typeof window !== 'undefined') {
    // Another tab signed in or out.
    window.addEventListener('storage', (event) => {
        if (event.key !== SESSION_KEY && event.key !== null) return;
        current = readStored();
        notify();
    });
}

/** The current session, or null when signed out or expired. The same object is returned until it changes. */
export function getSession() {
    if (!current) return null;
    if (isExpired(current)) return null;
    return current;
}

export function subscribeSession(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/**
 * Deletes everything on the device that can hold user data: every runtime cache (`api-get`, `images`
 * and any added later) and the IndexedDB data store and outbox. Only the Workbox precache is kept.
 */
async function wipeLocalData() {
    try {
        if (typeof caches !== 'undefined') {
            const names = await caches.keys();
            await Promise.all(names.filter((n) => !n.startsWith(PRECACHE_PREFIX)).map((n) => caches.delete(n)));
        }
    } catch {
        // Cache Storage unavailable (e.g. private mode): nothing to delete.
    }
    try {
        await clearAll();
    } catch {
        // IndexedDB unavailable: nothing to delete.
    }
}

/**
 * Saves a session from sign-in or first setup: { token, user, expiresAt }.
 * If another user used this device before, their cached data and outbox are deleted first.
 */
export async function setSession({ token, user, expiresAt }) {
    const session = {
        token,
        user: { id: user.id, fullName: user.fullName, email: user.email },
        expiresAt: expiresAt || null,
    };
    const lastUserId = storage.get(LAST_USER_KEY);
    if (lastUserId && lastUserId !== session.user.id) await wipeLocalData();
    storage.set(SESSION_KEY, JSON.stringify(session));
    storage.set(LAST_USER_KEY, session.user.id);
    storage.remove(REASON_KEY);
    current = session;
    notify();
    return session;
}

/** Updates the signed-in user's details (e.g. a new name) without touching the token. */
export function updateSessionUser(patch) {
    if (!current) return;
    current = { ...current, user: { ...current.user, ...patch } };
    storage.set(SESSION_KEY, JSON.stringify(current));
    notify();
}

/**
 * Drops the token only, for an expired or revoked session (a 401 from the API).
 * Cached data and the outbox stay, so unsynced changes replay after the same user signs in again.
 */
export function clearSession(reason = 'expired') {
    const had = Boolean(current);
    storage.remove(SESSION_KEY);
    current = null;
    if (had && reason) storage.set(REASON_KEY, reason);
    if (had) notify();
}

/** Why the last session ended ('expired'), read once by the sign-in screen. */
export function takeSessionEndReason() {
    const reason = storage.get(REASON_KEY);
    if (reason) storage.remove(REASON_KEY);
    return reason;
}

/** Full sign-out: forget the token, every runtime cache (API responses, images) and all IndexedDB data, including the outbox. */
export async function signOut() {
    clearSession(null);
    await wipeLocalData();
}
