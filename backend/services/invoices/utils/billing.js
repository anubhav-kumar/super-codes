'use strict';

/**
 * Billing calculation (product plan section 3 "Billing rules", backend plan section 5 P-08 "Billing algorithm").
 * Pure: no DynamoDB, no clock. Used by F-32 (generate), F-33 (generate for all clients) and F-36 (recalculate).
 * The frontend's src/utils/billing.js (F-31 attendance summary) follows the same steps, so both give the
 * same working days, billable days and amounts.
 *
 * Per placement and month, day by day within the placement's dates (entries on other days are ignored):
 *   1. a contract weekly off day is not a working day, whatever is marked on it (work on it is not billed);
 *   2. a HOLIDAY mark takes the day out of the working days;
 *   3. every other day is a working day: no entry = Unmarked (not billable), PRESENT = 1, HALF_DAY = 0.5,
 *      ABSENT, PAID_LEAVE, UNPAID_LEAVE and a WEEKLY_OFF mark (on a day that is not a contract weekly off
 *      day) = 0 (backend plan 7.3 item 2).
 * Amount: DAILY = rate x billable days; MONTHLY = rate x billable days / working days (0 without working days).
 * The MONTHLY denominator is the placement's own working days in the month, as the plan is written: a
 * placement starting mid-month with full presence bills the full monthly rate (backend plan 7.3 item 1, an
 * open product decision; only this file and the frontend's billing.js change if it is decided otherwise).
 * Weekdays come from the YYYY-MM-DD string in UTC (common/dates), never from the Lambda's local time.
 */

const { monthStart, monthEnd, eachDay, weekdayCode } = require('common/dates');

const DEFAULT_WEEKLY_OFF_DAYS = ['SAT', 'SUN'];
const OPEN_END = '9999-12-31';
/** Billable weight of a status on a working day, in half days (kept as integers, so no float drift). */
const BILLABLE_HALF_DAYS = { PRESENT: 2, HALF_DAY: 1 };

/** Round half away from zero to 2 decimals (backend plan 1.4): round2(2.345) = 2.35, round2(-2.345) = -2.35. */
function round2(x) {
    const n = Number(x);
    if (!Number.isFinite(n)) return 0;
    const r = (Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * 100)) / 100;
    return r === 0 ? 0 : r; // no -0
}

/**
 * Working, billable and unmarked days of one placement in one month.
 *   placement      { startDate, endDate? }            (no endDate = open-ended)
 *   month          'YYYY-MM'
 *   weeklyOffDays  ['SAT', 'SUN']                      the contract's weekly off day codes
 *   statusByDate   Map 'YYYY-MM-DD' -> status          the placement's attendance (any days; others ignored)
 * -> { workingDays, billableDays (a multiple of 0.5), unmarkedDays }
 */
function placementDays({ placement, month, weeklyOffDays, statusByDate }) {
    const offDays = new Set(weeklyOffDays);
    const from = placement.startDate > monthStart(month) ? placement.startDate : monthStart(month);
    const end = placement.endDate || OPEN_END;
    const to = end < monthEnd(month) ? end : monthEnd(month);

    let workingDays = 0;
    let billableHalfDays = 0;
    let unmarkedDays = 0;
    for (const date of eachDay(from, to)) {
        if (offDays.has(weekdayCode(date))) continue; // contract weekly off day: not a working day
        const status = statusByDate.get(date);
        if (status === 'HOLIDAY') continue; // holiday: not a working day
        workingDays += 1;
        if (!status) unmarkedDays += 1;
        else billableHalfDays += BILLABLE_HALF_DAYS[status] || 0;
    }
    return { workingDays, billableDays: billableHalfDays / 2, unmarkedDays };
}

/** DAILY: rate x billableDays; MONTHLY: rate x billableDays / workingDays (0 when workingDays is 0). Rounded. */
function lineAmount({ rateType, rate, workingDays, billableDays }) {
    if (rateType === 'MONTHLY') return workingDays === 0 ? 0 : round2((rate * billableDays) / workingDays);
    return round2(rate * billableDays);
}

/** Manual line amount = quantity x unitAmount, rounded (F-36). */
function manualLineAmount({ quantity, unitAmount }) {
    return round2(quantity * unitAmount);
}

/** employeeName (case-insensitive, unknown names last), then startDate, then placement id (as the attendance sheet). */
function byLineOrder(a, b) {
    if (a.employeeName !== b.employeeName) {
        if (a.employeeName === null) return 1;
        if (b.employeeName === null) return -1;
        const byName = a.employeeName.localeCompare(b.employeeName, undefined, { sensitivity: 'base' });
        if (byName !== 0) return byName;
    }
    if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
    return a.placementId < b.placementId ? -1 : a.placementId > b.placementId ? 1 : 0;
}

const orNull = (value) => (value === undefined || value === null ? null : value);

/**
 * The calculated lines and warnings of a client's invoice for a month.
 *   month       'YYYY-MM'
 *   placements  placement items active in the month: { id, contractId, employeeId, role, rateType, rateAmount,
 *               startDate, endDate? }
 *   contracts   Map contractId -> { reference, weeklyOffDays }
 *               weeklyOffDays as P-06 F-21 stores it: a list is used as is, so [] means no weekly off days;
 *               a missing or null value, or a contract that cannot be read, uses the default SAT, SUN
 *               (the same rule as the frontend's attendance sheet, src/utils/attendance.js weeklyOffDays())
 *   employees   Map employeeId -> { fullName, employeeCode }
 *   entries     attendance items of the client for the month: [{ placementId, date, status }]
 *   newLineId   () -> uuid
 * -> { calculatedLines, warnings }, one line per placement, sorted by employee name then startDate.
 *    warnings: { code: 'UNMARKED_DAYS', placementId, employeeName, employeeCode, unmarkedDays } in line order.
 */
function calculateLines({ month, placements, contracts, employees, entries, newLineId }) {
    const statusesByPlacement = new Map();
    for (const entry of entries) {
        if (!statusesByPlacement.has(entry.placementId)) statusesByPlacement.set(entry.placementId, new Map());
        statusesByPlacement.get(entry.placementId).set(entry.date, entry.status);
    }

    const rows = placements.map((placement) => {
        const contract = contracts.get(placement.contractId) || null;
        const employee = employees.get(placement.employeeId) || null;
        // [] = no weekly off days; missing / null / unreadable contract = SAT, SUN.
        const weeklyOffDays =
            contract && Array.isArray(contract.weeklyOffDays) ? contract.weeklyOffDays : DEFAULT_WEEKLY_OFF_DAYS;
        const days = placementDays({
            placement,
            month,
            weeklyOffDays,
            statusByDate: statusesByPlacement.get(placement.id) || new Map(),
        });
        const rate = Number(placement.rateAmount);
        return {
            startDate: placement.startDate, // sort only, not stored
            line: {
                lineId: newLineId(),
                placementId: placement.id,
                contractId: placement.contractId,
                contractReference: contract ? orNull(contract.reference) : null,
                employeeId: placement.employeeId,
                employeeName: employee ? orNull(employee.fullName) : null,
                employeeCode: employee ? orNull(employee.employeeCode) : null,
                role: orNull(placement.role),
                rateType: placement.rateType,
                rate,
                workingDays: days.workingDays,
                billableDays: days.billableDays,
                unmarkedDays: days.unmarkedDays,
                amount: lineAmount({ rateType: placement.rateType, rate, ...days }),
            },
        };
    });

    rows.sort((a, b) =>
        byLineOrder(
            { employeeName: a.line.employeeName, startDate: a.startDate, placementId: a.line.placementId },
            { employeeName: b.line.employeeName, startDate: b.startDate, placementId: b.line.placementId }
        )
    );

    const calculatedLines = rows.map((row) => row.line);
    const warnings = calculatedLines
        .filter((line) => line.unmarkedDays > 0)
        .map((line) => ({
            code: 'UNMARKED_DAYS',
            placementId: line.placementId,
            employeeName: line.employeeName,
            employeeCode: line.employeeCode,
            unmarkedDays: line.unmarkedDays,
        }));
    return { calculatedLines, warnings };
}

/**
 * subtotal = round2(sum of every line amount), taxAmount = round2(subtotal x taxRate / 100),
 * total = round2(subtotal + taxAmount). Line amounts are already rounded per line.
 */
function totals({ calculatedLines = [], manualLines = [], taxRate }) {
    // Line amounts have at most 2 decimals: add them as whole cents, so the sum has no float drift.
    const cents = [...calculatedLines, ...manualLines].reduce((acc, line) => acc + Math.round(Number(line.amount) * 100), 0);
    const subtotal = round2(cents / 100);
    const taxAmount = round2((subtotal * Number(taxRate || 0)) / 100);
    return { subtotal, taxAmount, total: round2(subtotal + taxAmount) };
}

module.exports = {
    DEFAULT_WEEKLY_OFF_DAYS,
    round2,
    placementDays,
    lineAmount,
    manualLineAmount,
    calculateLines,
    totals,
};
