'use strict';

/**
 * Items of the attendance table (backend plan section 3.9) and the public AttendanceEntry shape.
 *
 *   Entry item: { placementId, date, entityType: 'ATTENDANCE', employeeId, clientId, contractId,
 *                 clientMonth: '<clientId>#<YYYY-MM>', employeeMonth: '<employeeId>#<YYYY-MM>',
 *                 status, note?, createdAt, updatedAt }
 *
 * The key is natural (placementId + date), so there is at most one entry per placement and date, and every
 * write of a day is an idempotent upsert of that key (last write wins). A day with no entry is "Unmarked".
 * employeeId, clientId and contractId are copied from the placement, which never changes them (F-26).
 * employeeMonth has no GSI yet; the Later lookup by employee and month (P-10) adds byEmployeeMonth on it.
 * A note that is not set is absent from the item, never NULL; responses return null.
 */

const ATTENDANCE = 'ATTENDANCE';
const STATUSES = ['PRESENT', 'HALF_DAY', 'ABSENT', 'PAID_LEAVE', 'UNPAID_LEAVE', 'HOLIDAY', 'WEEKLY_OFF'];
const BY_CLIENT_MONTH_INDEX = 'byClientMonth';
const NOTE_MAX = 200;

function attendanceTable() {
    return process.env.ATTENDANCE_TABLE;
}

/** '2026-11-03' -> '2026-11' */
function monthOf(date) {
    return date.slice(0, 7);
}

/** Partition key of the byClientMonth index. */
function clientMonth(clientId, month) {
    return `${clientId}#${month}`;
}

function employeeMonth(employeeId, month) {
    return `${employeeId}#${month}`;
}

const orNull = (value) => (value === undefined ? null : value);

/** Public AttendanceEntry object: every documented field, null when unset. */
function toEntry(item) {
    return {
        placementId: item.placementId,
        date: item.date,
        employeeId: item.employeeId,
        clientId: item.clientId,
        contractId: item.contractId,
        status: item.status,
        note: orNull(item.note),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
}

module.exports = {
    ATTENDANCE,
    STATUSES,
    BY_CLIENT_MONTH_INDEX,
    NOTE_MAX,
    attendanceTable,
    monthOf,
    clientMonth,
    employeeMonth,
    toEntry,
};
