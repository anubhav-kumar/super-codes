import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { attendanceWrite, getAttendanceSheet } from '../api/attendance.js';
import { discardItem, enqueueWrite, replayOutbox } from '../offline/outbox.js';
import { cellKey } from '../utils/attendance.js';
import useOutbox from './useOutbox.js';
import useResource from './useResource.js';

// After this sheet's outbox items sync, the sheet reloads. If the reload does not show a synced change yet
// (the server read may lag a moment behind the write), the change stays on screen and the sheet reloads again,
// up to this many times, this far apart. After that the server's answer wins.
const RELOAD_DELAY_MS = 300;
const CONFIRM_RELOADS = 3;
const CONFIRM_RELOAD_MS = 1500;

const normNote = (note) => (note && String(note).trim()) || null;
const sameEntry = (server, cell) => {
    if (!cell.status) return !server;
    return Boolean(server) && server.status === cell.status && normNote(server.note) === normNote(cell.note);
};

const isSheetItem = (item, month) => item.meta && item.meta.kind === 'attendance' && item.meta.month === month;

/**
 * The attendance sheet of a client and month (F-28), merged with this device's unsynced changes.
 *
 * Returns {
 *   resource                  useResource() result for GET /attendance/sheet (four screen states)
 *   sheet                     the server data, or null
 *   cells                     Map cellKey -> { status, note, sync: 'saved' | 'pending' | 'failed', itemId, error }
 *                             (days with no entry and no change are absent)
 *   pendingCount, failedCount cells waiting to sync / not saved
 *   failed                    [{ key, placementId, date, status, note, itemId, error }]
 *   mark({ placementId, date, status, note })   status null clears the day
 *   retry(itemId), discard(itemId)
 * }
 *
 * Every change goes through the outbox, online or offline: enqueueWrite(), then replayOutbox() at once.
 * Overlay rule: for each cell, the latest outbox item that contains it wins over the server data. Cached server
 * data is never edited; the overlay is computed on every render. When an item of this month leaves the outbox
 * (synced), the sheet reloads from the server.
 */
export default function useAttendanceSheet(clientId, month, { enabled = true } = {}) {
    const resource = useResource(({ signal }) => getAttendanceSheet(clientId, month, { signal }), [clientId, month], {
        enabled,
    });
    const { items, retry, discard } = useOutbox();
    const { reload } = resource;

    const sheetItems = useMemo(() => items.filter((i) => isSheetItem(i, month)), [items, month]);

    // Changes that left the outbox but may not be in the loaded sheet yet: key -> { cell, attempts }.
    // Kept in a ref (read by effects and the overlay) with a counter that re-renders when it changes.
    const settledRef = useRef(new Map());
    const [settledVersion, bumpSettled] = useReducer((n) => n + 1, 0);
    const prevItemsRef = useRef(null);
    const replacedIdsRef = useRef(new Set()); // items mark() dropped because a newer change replaced them
    const reloadTimerRef = useRef(null);

    const scheduleReload = useCallback(
        (delay) => {
            clearTimeout(reloadTimerRef.current);
            reloadTimerRef.current = setTimeout(reload, delay);
        },
        [reload]
    );
    useEffect(() => () => clearTimeout(reloadTimerRef.current), []);

    // Reset what we track when the sheet changes. Declared before the effect below, so it runs first.
    useEffect(() => {
        prevItemsRef.current = null;
        settledRef.current = new Map();
        bumpSettled();
    }, [clientId, month]);

    // Detect this month's items leaving the outbox. A pending item that disappears was sent; a failed one that
    // disappears was discarded (replay never deletes failed items), so its change is dropped.
    useEffect(() => {
        const prev = prevItemsRef.current;
        prevItemsRef.current = sheetItems;
        if (!prev) return;
        const now = new Set(sheetItems.map((i) => i.id));
        const gone = prev.filter((i) => !now.has(i.id));
        if (gone.length === 0) return;
        const sent = gone.filter((i) => i.status === 'pending' && !replacedIdsRef.current.has(i.id));
        for (const i of gone) replacedIdsRef.current.delete(i.id);
        if (sent.length > 0) {
            const next = new Map(settledRef.current);
            for (const item of sent) {
                for (const cell of item.meta.cells || []) {
                    next.set(cellKey(cell.placementId, cell.date), { cell, attempts: 0 });
                }
            }
            settledRef.current = next;
            bumpSettled();
        }
        scheduleReload(RELOAD_DELAY_MS);
    }, [sheetItems, scheduleReload]);

    // After each load, drop settled changes the server now shows; reload again for the others, a few times.
    const data = resource.data;
    useEffect(() => {
        if (!data || settledRef.current.size === 0) return;
        const server = new Map((data.entries || []).map((e) => [cellKey(e.placementId, e.date), e]));
        const next = new Map();
        for (const [key, value] of settledRef.current) {
            if (sameEntry(server.get(key), value.cell)) continue;
            if (value.attempts + 1 >= CONFIRM_RELOADS) continue;
            next.set(key, { ...value, attempts: value.attempts + 1 });
        }
        settledRef.current = next;
        bumpSettled();
        if (next.size > 0) scheduleReload(CONFIRM_RELOAD_MS);
    }, [data, scheduleReload]);

    const cells = useMemo(() => {
        const map = new Map();
        for (const e of (data && data.entries) || []) {
            map.set(cellKey(e.placementId, e.date), {
                status: e.status,
                note: e.note || null,
                sync: 'saved',
                itemId: null,
                error: null,
            });
        }
        for (const [key, { cell }] of settledRef.current) {
            if (cell.status) map.set(key, { status: cell.status, note: cell.note || null, sync: 'saved', itemId: null, error: null });
            else map.delete(key);
        }
        // Outbox items are oldest first, so later items overwrite earlier ones.
        for (const item of sheetItems) {
            for (const cell of item.meta.cells || []) {
                map.set(cellKey(cell.placementId, cell.date), {
                    status: cell.status || null,
                    note: cell.note || null,
                    sync: item.status === 'failed' ? 'failed' : 'pending',
                    itemId: item.id,
                    error: item.error || null,
                });
            }
        }
        return map;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, settledVersion, sheetItems]);

    const { pendingCount, failedCount, failed } = useMemo(() => {
        let pending = 0;
        const failedCells = [];
        for (const [key, c] of cells) {
            if (c.sync === 'pending') pending += 1;
            else if (c.sync === 'failed') {
                const [placementId, date] = key.split('|');
                failedCells.push({ key, placementId, date, ...c });
            }
        }
        return { pendingCount: pending, failedCount: failedCells.length, failed: failedCells };
    }, [cells]);

    const mark = useCallback(
        async ({ placementId, date, status, note }) => {
            const req = attendanceWrite({ clientId, month, cells: [{ placementId, date, status: status || null, note }] });
            // Collapse to the latest write per placement + date: older single-day items for this day (pending or
            // failed) are dropped. The server keeps the last write it receives, so a failed one retried later, or
            // two queued writes, could otherwise leave the wrong final state. An item already being sent still
            // goes first, because the outbox replays one item at a time in order.
            const key = cellKey(placementId, date);
            const superseded = sheetItems.filter((i) =>
                (i.meta.cells || []).every((c) => cellKey(c.placementId, c.date) === key)
            );
            for (const item of superseded) {
                replacedIdsRef.current.add(item.id);
                await discardItem(item.id);
            }
            await enqueueWrite(req);
            replayOutbox().catch(() => {});
        },
        [clientId, month, sheetItems]
    );

    return {
        resource,
        sheet: data || null,
        cells,
        pendingCount,
        failedCount,
        failed,
        mark,
        retry,
        discard,
    };
}
