import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import {
    attendanceFillWrites,
    attendanceHolidayWrites,
    attendanceWrite,
    getAttendanceSheet,
    trimBatchWrite,
} from '../api/attendance.js';
import { discardItem, enqueueWrite, getSentResult, replayOutbox, updateFailedItem } from '../offline/outbox.js';
import { cellKey, isBatchItem, isFillItem } from '../utils/attendance.js';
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

// The server compares placement ids in lowercase; the skipped list is matched the same way.
const lowerKey = (placementId, date) => cellKey(String(placementId).toLowerCase(), date);

/** A fill (F-29) only sets days that have no status: true when the merged map has none for `key`. */
const isOpen = (map, key) => {
    const cur = map.get(key);
    return !cur || !cur.status;
};

/**
 * The attendance sheet of a client and month (F-28), merged with this device's unsynced changes.
 *
 * Returns {
 *   resource                  useResource() result for GET /attendance/sheet (four screen states)
 *   sheet                     the server data, or null
 *   cells                     Map cellKey -> { status, note, sync: 'saved' | 'pending' | 'failed', itemId, error }
 *                             (days with no entry and no change are absent)
 *   pendingCount, failedCount cells waiting to sync / not saved
 *   failed                    [{ key, placementId, date, status, note, itemId, error, batch, op }]
 *   mark({ placementId, date, status, note })   status null clears the day
 *   fillPresent([{ placementId, date }])         "Mark remaining as Present" (F-29), resolves to the day count
 *   markHoliday({ date, placementIds, note })    "Mark as holiday for all" (F-30), resolves to the placement count
 *   retry(itemId), discard(itemId)
 * }
 * A cell from a batch item (fill or holiday) also has `batch`, the number of days in that item (Retry and Discard
 * act on all of them), and `op` ('fill' or 'holiday').
 * Option onBatchSynced({ op, date, written, skipped: { ALREADY_MARKED, OUTSIDE_PLACEMENT, PLACEMENT_NOT_FOUND } })
 * runs when this tab sends a batch item of this month (written is null when the response is not known; date is the
 * holiday's day).
 *
 * Every change goes through the outbox, online or offline: enqueueWrite(), then replayOutbox() at once.
 * Overlay rule: for each cell, the latest outbox item that contains it wins over the server data. A fill item
 * (FILL_UNMARKED) only shows on days that have no status at that point, as the server only writes those. A holiday
 * item (OVERWRITE) is unconditional, so its days show as Holiday whatever was there. Cached server data is never
 * edited; the overlay is computed on every render. When an item of this month leaves the outbox (synced), the
 * sheet reloads from the server.
 */
export default function useAttendanceSheet(clientId, month, { enabled = true, onBatchSynced } = {}) {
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
    const onBatchSyncedRef = useRef(onBatchSynced);
    onBatchSyncedRef.current = onBatchSynced;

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
                const fill = isFillItem(item);
                const batch = isBatchItem(item);
                // A batch's skipped days (any 200 is a success) were left as they were: nothing to keep on screen.
                const result = batch ? getSentResult(item.id) : undefined;
                const skipped = result && Array.isArray(result.skipped) ? result.skipped : null;
                const skippedKeys = new Set((skipped || []).map((x) => lowerKey(x.placementId, x.date)));
                for (const cell of item.meta.cells || []) {
                    if (skippedKeys.has(lowerKey(cell.placementId, cell.date))) continue;
                    next.set(cellKey(cell.placementId, cell.date), { cell, attempts: 0, fill });
                }
                if (batch && onBatchSyncedRef.current) {
                    const counts = { ALREADY_MARKED: 0, OUTSIDE_PLACEMENT: 0, PLACEMENT_NOT_FOUND: 0 };
                    for (const x of skipped || []) counts[x.reason] = (counts[x.reason] || 0) + 1;
                    const written = result && Array.isArray(result.written) ? result.written.length : null;
                    const first = (item.meta.cells || [])[0];
                    onBatchSyncedRef.current({ op: item.meta.op, date: first ? first.date : null, written, skipped: counts });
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
            // A fill is done once the server shows any entry for the day (Present, or what was there before).
            if (value.fill ? Boolean(server.get(key)) : sameEntry(server.get(key), value.cell)) continue;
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
        for (const [key, { cell, fill }] of settledRef.current) {
            if (fill && !isOpen(map, key)) continue;
            if (cell.status) map.set(key, { status: cell.status, note: cell.note || null, sync: 'saved', itemId: null, error: null });
            else map.delete(key);
        }
        // Outbox items are oldest first, so later items overwrite earlier ones.
        for (const item of sheetItems) {
            const fill = isFillItem(item); // conditional: only days with no status; a holiday overwrites any status
            const batch = isBatchItem(item);
            const itemCells = item.meta.cells || [];
            for (const cell of itemCells) {
                const key = cellKey(cell.placementId, cell.date);
                if (fill && !isOpen(map, key)) continue;
                map.set(key, {
                    status: cell.status || null,
                    note: cell.note || null,
                    sync: item.status === 'failed' ? 'failed' : 'pending',
                    itemId: item.id,
                    error: item.error || null,
                    batch: batch ? itemCells.length : 0,
                    op: batch ? item.meta.op : null,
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

    // Before a new change to the days in `keys` is queued, older changes to those days that could land after it are
    // removed, so the server ends with the newest change:
    //   - older single-day items for one of these days (pending or failed) are dropped. The server keeps the last
    //     write it receives, so a failed one retried later, or two queued writes, could leave the wrong final state.
    //     An item already being sent still goes first, because the outbox replays one item at a time in order.
    //   - a batch (F-29 fill or F-30 holiday) is never dropped for this. A pending batch is sent before the new
    //     change (oldest first), so the day ends with the new change. A failed batch would be retried after it, so
    //     these days are taken out of it (an OVERWRITE holiday would otherwise overwrite them); a batch left with no
    //     day is dropped.
    const supersede = useCallback(
        async (keys) => {
            const inKeys = (c) => keys.has(cellKey(c.placementId, c.date));
            for (const item of sheetItems) {
                const itemCells = item.meta.cells || [];
                if (!isBatchItem(item)) {
                    if (itemCells.length > 0 && itemCells.every(inKeys)) {
                        replacedIdsRef.current.add(item.id);
                        await discardItem(item.id);
                    }
                    continue;
                }
                if (item.status !== 'failed' || !itemCells.some(inKeys)) continue;
                const trimmed = trimBatchWrite(item, (c) => !inKeys(c));
                if (trimmed) {
                    await updateFailedItem(item.id, trimmed);
                } else {
                    replacedIdsRef.current.add(item.id);
                    await discardItem(item.id);
                }
            }
        },
        [sheetItems]
    );

    const mark = useCallback(
        async ({ placementId, date, status, note }) => {
            const req = attendanceWrite({ clientId, month, cells: [{ placementId, date, status: status || null, note }] });
            await supersede(new Set([cellKey(placementId, date)]));
            await enqueueWrite(req);
            replayOutbox().catch(() => {});
        },
        [clientId, month, supersede]
    );

    // "Mark as holiday for all" (F-30): one OVERWRITE item for every placement active on `date` (holidayPlan() on the
    // merged view), sent like any other change, online or offline. It is unconditional, like a single-day change, so
    // the same supersede rule applies to its days first.
    const markHoliday = useCallback(
        async ({ date, placementIds, note }) => {
            const writes = attendanceHolidayWrites({ clientId, month, date, placementIds, note });
            if (writes.length === 0) return 0;
            await supersede(new Set(placementIds.map((id) => cellKey(id, date))));
            for (const w of writes) await enqueueWrite(w);
            replayOutbox().catch(() => {});
            return placementIds.length;
        },
        [clientId, month, supersede]
    );

    // "Mark remaining as Present" (F-29): the days come from remainingWorkingCells() on the merged view. One
    // outbox item per request (up to BATCH_MAX days each), sent like any other change, online or offline.
    const fillPresent = useCallback(
        async (fillCells) => {
            const writes = attendanceFillWrites({ clientId, month, cells: fillCells });
            for (const w of writes) await enqueueWrite(w);
            if (writes.length > 0) replayOutbox().catch(() => {});
            return fillCells.length;
        },
        [clientId, month]
    );

    return {
        resource,
        sheet: data || null,
        cells,
        pendingCount,
        failedCount,
        failed,
        mark,
        fillPresent,
        markHoliday,
        retry,
        discard,
    };
}
