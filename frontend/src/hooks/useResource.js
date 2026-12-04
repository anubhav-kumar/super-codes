import { useCallback, useEffect, useRef, useState } from 'react';
import { getNetworkStatus, subscribeNetworkStatus } from '../offline/network.js';

/**
 * Loads data through an API function and tracks the four screen states.
 *
 *   const resource = useResource(({ signal }) => getEmployee(id, { signal }), [id]);
 *
 * `load({ signal })` must return the api/client.js result: { data, fromCache, fetchedAt }.
 * Returns { status, data, fromCache, fetchedAt, error, reload, refreshing }, where status is
 *   loading     - first load in flight (or a retry after an error)
 *   loaded      - data is there (fromCache: served by the service worker; show StaleDataNotice)
 *   not-found   - the API answered 404
 *   unavailable - offline and nothing cached
 *   error       - any other failure (error is the ApiError)
 * It reloads by itself when the app goes from offline to online, ignores results of stale
 * requests (aborts on unmount and when `deps` change), and keeps showing loaded data while a
 * reload runs (`refreshing`). Pass `{ enabled: false }` to wait (e.g. until an ID is known).
 */
export default function useResource(load, deps = [], { enabled = true } = {}) {
    const [state, setState] = useState({
        status: 'loading',
        data: null,
        fromCache: false,
        fetchedAt: null,
        error: null,
        refreshing: false,
    });
    const loadRef = useRef(load);
    loadRef.current = load;
    const controllerRef = useRef(null);
    const statusRef = useRef(state.status);
    statusRef.current = state.status;

    const run = useCallback(
        async ({ reset = false } = {}) => {
            if (controllerRef.current) controllerRef.current.abort();
            const controller = new AbortController();
            controllerRef.current = controller;

            setState((s) =>
                reset || s.status !== 'loaded'
                    ? { status: 'loading', data: null, fromCache: false, fetchedAt: null, error: null, refreshing: false }
                    : { ...s, refreshing: true }
            );

            try {
                const res = await loadRef.current({ signal: controller.signal });
                if (controller.signal.aborted) return;
                setState({
                    status: 'loaded',
                    data: res ? res.data : null,
                    fromCache: Boolean(res && res.fromCache),
                    fetchedAt: (res && res.fetchedAt) || null,
                    error: null,
                    refreshing: false,
                });
            } catch (err) {
                if (controller.signal.aborted || (err && err.name === 'AbortError')) return;
                setState((s) => {
                    // A failed reload keeps the data already on screen.
                    if (s.status === 'loaded' && !reset) {
                        return { ...s, refreshing: false, fromCache: s.fromCache || Boolean(err && err.offline) };
                    }
                    let status = 'error';
                    if (err && err.offline) status = 'unavailable';
                    else if (err && err.status === 404) status = 'not-found';
                    return { status, data: null, fromCache: false, fetchedAt: null, error: err, refreshing: false };
                });
            } finally {
                if (controllerRef.current === controller) controllerRef.current = null;
            }
        },
        []
    );

    useEffect(() => {
        if (!enabled) return undefined;
        run({ reset: true });
        return () => {
            if (controllerRef.current) controllerRef.current.abort();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled, run, ...deps]);

    // Refetch visible data when connectivity returns.
    useEffect(() => {
        if (!enabled) return undefined;
        let wasOnline = getNetworkStatus().online;
        return subscribeNetworkStatus((net) => {
            const cameBack = net.online && !wasOnline;
            wasOnline = net.online;
            if (cameBack && statusRef.current !== 'loading') run();
        });
    }, [enabled, run]);

    const reload = useCallback(() => run(), [run]);

    return { ...state, reload };
}
