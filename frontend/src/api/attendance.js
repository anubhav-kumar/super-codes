import { request } from './client.js';

/** Attendance (API contract P-07, service attendance: /attendance). Every call sends the token. */

/**
 * GET /attendance/sheet?clientId=uuid&month=YYYY-MM
 *   200 { clientId, clientName, month, monthStart, monthEnd,
 *         placements: [{ placementId, contractId, contractReference, weeklyOffDays, employeeId, employeeName,
 *                        employeeCode, role, startDate, endDate }],   // active at any time in the month
 *         entries: [AttendanceEntry] }                                // every entry of those placements in the month
 *   400 VALIDATION_FAILED (clientId or month missing or invalid), 404 CLIENT_NOT_FOUND.
 * AttendanceEntry: { placementId, date, employeeId, clientId, contractId, status, note, createdAt, updatedAt }.
 * Always the same URL for a client and month, so the service worker's cached copy serves the sheet offline.
 */
export function getAttendanceSheet(clientId, month, { signal } = {}) {
    const query = `clientId=${encodeURIComponent(clientId)}&month=${encodeURIComponent(month)}`;
    return request(`/attendance/sheet?${query}`, { signal });
}

const entryPath = (placementId, date) =>
    `/attendance/entries/${encodeURIComponent(placementId)}/${encodeURIComponent(date)}`;

/**
 * Builds the outbox request for one attendance change. It sends nothing itself: the caller passes the result
 * to enqueueWrite() and then calls replayOutbox(), online or offline (frontend plan, P-07 offline writes).
 *
 *   attendanceWrite({ clientId, month, cells: [{ placementId, date, status, note }] })
 *     -> { method, path, body, meta: { kind: 'attendance', clientId, month, cells } }
 *
 * F-28 sends one cell:
 *   status set  -> PUT /attendance/entries/{placementId}/{date}  { status, note? }   200 AttendanceEntry
 *                  (create or replace, last write wins; a note left out is cleared)
 *   status null -> DELETE /attendance/entries/{placementId}/{date}                 204 (the day becomes Unmarked)
 * Both are idempotent per placement and date, so an outbox replay never makes duplicates.
 * Errors that fail the item: 400 VALIDATION_FAILED, 404 PLACEMENT_NOT_FOUND, 409 DATE_OUTSIDE_PLACEMENT.
 * Bulk actions use POST /attendance/entries/batch: F-29 with attendanceFillWrites(), F-30 with
 * attendanceHolidayWrites() below.
 */
export function attendanceWrite({ clientId, month, cells }) {
    if (!Array.isArray(cells) || cells.length !== 1) {
        throw new Error('attendanceWrite takes exactly one cell');
    }
    const [cell] = cells;
    const note = cell.status && cell.note && String(cell.note).trim() ? String(cell.note).trim() : null;
    const metaCell = { placementId: cell.placementId, date: cell.date, status: cell.status || null, note };
    const meta = { kind: 'attendance', clientId, month, cells: [metaCell] };
    const path = entryPath(cell.placementId, cell.date);

    if (!metaCell.status) return { method: 'DELETE', path, body: undefined, meta };
    const body = note ? { status: metaCell.status, note } : { status: metaCell.status };
    return { method: 'PUT', path, body, meta };
}

/** The most entries POST /attendance/entries/batch takes in one request. */
export const BATCH_MAX = 1000;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * The outbox label of a batch item, from its meta (op, month, cells). Recomputed when a failed batch is trimmed.
 *   fill    -> "Attendance 2026-12 · Mark remaining as Present · 14 days"
 *   holiday -> "Attendance 2026-12 · Holiday on 2026-12-25 · 6 employees"
 */
export function batchLabel({ op, month, cells }) {
    const n = cells.length;
    if (op === 'holiday') {
        const date = n > 0 ? cells[0].date : '';
        return `Attendance ${month} · Holiday on ${date} · ${plural(n, 'employee', 'employees')}`;
    }
    return `Attendance ${month} · Mark remaining as Present · ${plural(n, 'day', 'days')}`;
}

/** One POST /attendance/entries/batch outbox request per BATCH_MAX cells. cells: [{ placementId, date, status, note }]. */
function batchWrites({ op, mode, clientId, month, cells }) {
    const writes = [];
    for (let i = 0; i < cells.length; i += BATCH_MAX) {
        const part = cells.slice(i, i + BATCH_MAX);
        const meta = { kind: 'attendance', op, clientId, month, cells: part };
        writes.push({
            method: 'POST',
            path: '/attendance/entries/batch',
            body: { mode, entries: part.map(batchEntry) },
            meta: { ...meta, label: batchLabel(meta) },
        });
    }
    return writes;
}

const batchEntry = (c) =>
    c.note ? { placementId: c.placementId, date: c.date, status: c.status, note: c.note } : { placementId: c.placementId, date: c.date, status: c.status };

/**
 * Builds the outbox requests for "Mark remaining as Present" (F-29). It sends nothing itself.
 *
 *   attendanceFillWrites({ clientId, month, cells: [{ placementId, date }] })
 *     -> [{ method: 'POST', path, body, meta: { kind: 'attendance', op: 'fill', label, clientId, month, cells } }]
 *
 * POST /attendance/entries/batch  { mode: 'FILL_UNMARKED', entries: [{ placementId, date, status: 'PRESENT' }] }
 *   200 { written: [AttendanceEntry], skipped: [{ placementId, date, reason }] }
 *       reason: ALREADY_MARKED | OUTSIDE_PLACEMENT | PLACEMENT_NOT_FOUND. Every 200 is a success: a day that has any
 *       entry when the request arrives is left as it is (ALREADY_MARKED), so a replay writes nothing twice.
 *   400 VALIDATION_FAILED (nothing is written).
 * The device decides the days (Unmarked working days inside the placement dates, up to the chosen date); the
 * server has no date parameter and does not re-check weekly off days. 1 to BATCH_MAX entries per request, so a
 * larger fill becomes several requests (in order).
 */
export function attendanceFillWrites({ clientId, month, cells }) {
    if (!Array.isArray(cells) || cells.length === 0) return [];
    const metaCells = cells.map((c) => ({ placementId: c.placementId, date: c.date, status: 'PRESENT', note: null }));
    return batchWrites({ op: 'fill', mode: 'FILL_UNMARKED', clientId, month, cells: metaCells });
}

/**
 * Builds the outbox requests for "Mark as holiday for all" (F-30). It sends nothing itself.
 *
 *   attendanceHolidayWrites({ clientId, month, date, placementIds: [uuid], note })
 *     -> [{ method: 'POST', path, body, meta: { kind: 'attendance', op: 'holiday', label, clientId, month, cells } }]
 *
 * POST /attendance/entries/batch  { mode: 'OVERWRITE', entries: [{ placementId, date, status: 'HOLIDAY', note? }] }
 *   one entry per sheet placement active on the date, all with the same date and note
 *   200 { written: [AttendanceEntry], skipped: [{ placementId, date, reason: OUTSIDE_PLACEMENT | PLACEMENT_NOT_FOUND }] }
 *       OVERWRITE is unconditional (the same write as a single-day PUT): any status that day becomes Holiday, and a
 *       note left out or blank clears the day's note. A replay writes the same items again.
 *   400 VALIDATION_FAILED (nothing is written).
 */
export function attendanceHolidayWrites({ clientId, month, date, placementIds, note }) {
    if (!Array.isArray(placementIds) || placementIds.length === 0) return [];
    const clean = note && String(note).trim() ? String(note).trim() : null;
    const metaCells = placementIds.map((placementId) => ({ placementId, date, status: 'HOLIDAY', note: clean }));
    return batchWrites({ op: 'holiday', mode: 'OVERWRITE', clientId, month, cells: metaCells });
}

/**
 * The request of a failed batch item without some of its days (a later change replaced them), as
 * { body, meta } for updateFailedItem(), or null when no day is left. `keep(cell)` decides which days stay.
 */
export function trimBatchWrite(item, keep) {
    const cells = (item.meta.cells || []).filter(keep);
    if (cells.length === 0) return null;
    const meta = { ...item.meta, cells };
    return { body: { ...item.body, entries: cells.map(batchEntry) }, meta: { ...meta, label: batchLabel(meta) } };
}
