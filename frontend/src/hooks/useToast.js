import { useSyncExternalStore } from 'react';

/**
 * Short success or error messages at the bottom of the screen, 3 s each.
 *   const toast = useToast();  toast.show('Saved');  toast.show('Not saved', { tone: 'danger' });
 * The host (components/ui/Toast.jsx) is rendered once in App.jsx.
 */
const DURATION_MS = 3000;
let toasts = [];
let nextId = 1;
const listeners = new Set();

function emit() {
    for (const l of listeners) l();
}

export function dismissToast(id) {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
}

export function showToast(message, { tone = 'success', duration = DURATION_MS } = {}) {
    const id = nextId++;
    toasts = [...toasts.slice(-2), { id, message, tone }];
    emit();
    setTimeout(() => dismissToast(id), duration);
    return id;
}

export function subscribeToasts(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export const getToasts = () => toasts;

export function useToasts() {
    return useSyncExternalStore(subscribeToasts, getToasts, getToasts);
}

const api = { show: showToast, dismiss: dismissToast };

export default function useToast() {
    return api;
}
