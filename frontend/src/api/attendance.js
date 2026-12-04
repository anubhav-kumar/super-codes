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
 * Bulk actions (F-29, F-30) use POST /attendance/entries/batch and add their own builder here.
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
