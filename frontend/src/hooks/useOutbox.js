import { useSyncExternalStore } from 'react';
import { discardItem, listOutbox, retryItem, subscribeOutbox } from '../offline/outbox.js';

/**
 * Subscribes to the outbox: { items, pendingCount, failedCount, retry(id), discard(id) }.
 * One shared snapshot for the whole app, re-read from IndexedDB after every outbox change.
 */
const EMPTY = { items: [], pendingCount: 0, failedCount: 0 };
let snapshot = EMPTY;
const listeners = new Set();
let unsubscribeOutbox = null;
let loadSeq = 0;

async function load() {
    const seq = ++loadSeq;
    let items = [];
    try {
        items = await listOutbox();
    } catch {
        items = [];
    }
    if (seq !== loadSeq) return; // a newer load is running
    snapshot = {
        items,
        pendingCount: items.filter((i) => i.status === 'pending').length,
        failedCount: items.filter((i) => i.status === 'failed').length,
    };
    for (const l of listeners) l();
}

function subscribe(listener) {
    listeners.add(listener);
    if (!unsubscribeOutbox) {
        unsubscribeOutbox = subscribeOutbox(load);
        load();
    }
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && unsubscribeOutbox) {
            unsubscribeOutbox();
            unsubscribeOutbox = null;
        }
    };
}

const getSnapshot = () => snapshot;

export default function useOutbox() {
    const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    return { ...state, retry: retryItem, discard: discardItem };
}
