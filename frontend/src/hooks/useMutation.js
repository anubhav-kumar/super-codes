import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../api/client.js';

const OFFLINE_MESSAGE = 'You are offline. Nothing was saved.';

const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/**
 * Maps a VALIDATION_FAILED error's details ([{ field, message }]) to { [field]: message }.
 * `field` is the API's dot path (e.g. "email", "bank.accountNumber", "manualLines[2].quantity").
 */
export function fieldErrorsFrom(error) {
    if (!error || !Array.isArray(error.details)) return {};
    const out = {};
    for (const d of error.details) {
        if (d && d.field && !out[d.field]) out[d.field] = capitalize(String(d.message || 'Check this field'));
    }
    return out;
}

/**
 * Runs an online-only write.
 *
 *   const save = useMutation((data) => updateEmployee(id, data));
 *   const { ok, data, error } = await save.run(form);
 *
 * run() never throws: it resolves to { ok: true, data } (the API result's data) or { ok: false, error }.
 * State: { running, error, fieldErrors, reset }. An offline failure becomes "You are offline. Nothing was saved."
 * fieldErrors holds the server's field errors (VALIDATION_FAILED details) by field path.
 */
export default function useMutation(fn) {
    const fnRef = useRef(fn);
    fnRef.current = fn;
    const [state, setState] = useState({ running: false, error: null, fieldErrors: {} });

    const run = useCallback(async (...args) => {
        setState({ running: true, error: null, fieldErrors: {} });
        try {
            const res = await fnRef.current(...args);
            setState({ running: false, error: null, fieldErrors: {} });
            return { ok: true, data: res && typeof res === 'object' && 'data' in res ? res.data : res };
        } catch (err) {
            const error =
                err && err.offline ? new ApiError(OFFLINE_MESSAGE, { offline: true }) : err instanceof Error ? err : new Error(String(err));
            setState({ running: false, error, fieldErrors: fieldErrorsFrom(error) });
            return { ok: false, error };
        }
    }, []);

    const reset = useCallback(() => setState({ running: false, error: null, fieldErrors: {} }), []);

    return { run, reset, ...state };
}
