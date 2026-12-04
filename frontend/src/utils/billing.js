import { monthDays, weekdayOf } from './format.js';

/**
 * Billing rules (product plan section 3, "Billing rules (used by invoices)"), quoted:
 *
 *   - "Working days of a placement in a month = days within the placement's start/end dates in that month that are
 *     not the contract's weekly off days and not marked Holiday."
 *   - "Billable days = Present × 1 + Half day × 0.5, counted on working days only. Absent, Paid leave, Unpaid leave
 *     and Unmarked days are not billable. Work on a weekly off day or holiday is not billed (overtime is out of
 *     scope)."
 *   - "Daily rate line amount = rate × billable days. Monthly rate line amount = rate × billable days ÷ working days
 *     (pro-rata; a full month of presence bills the full monthly rate)."
 *   - "Tax amount = subtotal × client tax rate. Amounts are rounded to 2 decimals per line."
 *
 * This file follows the invoice backend's algorithm (backend plan section 5, P-08, services/invoices/utils/billing.js)
 * step by step, so the attendance summary (F-31) and the invoice (F-32) give the same numbers:
 *   - days outside the placement's dates are ignored, and so are entries on them;
 *   - a contract weekly off day is never a working day, whatever is marked on it (a Holiday on it is not counted as
 *     a Holiday either);
 *   - a Holiday mark on any other day takes the day out of the working days;
 *   - a "Weekly off" mark on a day that is not a contract weekly off day is a working day that is not billable
 *     (backend plan 7.3 item 2, frontend plan assumption 4);
 *   - the Monthly rate denominator is the placement's own working days in the month (backend plan 7.3 item 1);
 *   - weekdays come from the YYYY-MM-DD string (UTC), never from the device's time zone.
 * Pure: no React, no network. P-08 can import it on the frontend.
 */

/** Billable weight of a status on a working day. Every other status (and no status) bills 0. */
export const BILLABLE_WEIGHT = { PRESENT: 1, HALF_DAY: 0.5 };

/** Statuses counted per placement on its working days (plus HOLIDAY, counted on the days it takes out). */
export const SUMMARY_STATUSES = ['PRESENT', 'HALF_DAY', 'ABSENT', 'PAID_LEAVE', 'UNPAID_LEAVE', 'HOLIDAY', 'WEEKLY_OFF'];

/** Round half away from zero to 2 decimals, as the backend's round2 (backend plan 1.4). */
export function round2(x) {
    const n = Number(x);
    if (!Number.isFinite(n)) return 0;
    return (Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * 100)) / 100;
}

/** entries -> Map date -> status. Accepts [{ date, status }] or a Map date -> status; a later entry for a day wins. */
function statusByDate(entries) {
    if (entries instanceof Map) return entries;
    const map = new Map();
    for (const e of entries || []) {
        if (e && e.date && e.status) map.set(e.date, e.status);
    }
    return map;
}

/**
 * The billing figures of one placement for one month.
 *
 *   summarizePlacement({
 *     placement,      { startDate: 'YYYY-MM-DD', endDate: 'YYYY-MM-DD' | null }   (end null = open)
 *     month,          'YYYY-MM'
 *     entries,        [{ date, status }] or Map date -> status: the placement's attendance (other days are ignored)
 *     weeklyOffDays,  ['SAT', 'SUN']: the contract's weekly off day codes
 *   }) -> {
 *     workingDays,    days in the placement's dates, not a contract weekly off day, not marked Holiday
 *     billableDays,   PRESENT × 1 + HALF_DAY × 0.5 on working days (a multiple of 0.5)
 *     unmarkedDays,   working days with no status
 *     unmarkedDates,  those days, in order
 *     counts,         { PRESENT, HALF_DAY, ABSENT, PAID_LEAVE, UNPAID_LEAVE, WEEKLY_OFF } on working days, and
 *                     HOLIDAY = the Holiday marks that took a day out of the working days
 *     offDayWork,     Present or Half day marks on contract weekly off days (not billed)
 *     placementDays,  days of the month inside the placement's dates
 *   }
 * workingDays = counts.PRESENT + HALF_DAY + ABSENT + PAID_LEAVE + UNPAID_LEAVE + WEEKLY_OFF + unmarkedDays.
 * Example: 20 working days with 18 Present and 2 Half day -> billableDays 19.
 */
export function summarizePlacement({ placement, month, entries, weeklyOffDays }) {
    const byDate = statusByDate(entries);
    const offDays = new Set(Array.isArray(weeklyOffDays) ? weeklyOffDays : []);
    const start = (placement && placement.startDate) || null;
    const end = (placement && placement.endDate) || null;

    const counts = { PRESENT: 0, HALF_DAY: 0, ABSENT: 0, PAID_LEAVE: 0, UNPAID_LEAVE: 0, HOLIDAY: 0, WEEKLY_OFF: 0 };
    const unmarkedDates = [];
    let workingDays = 0;
    let halfUnits = 0; // billable days × 2, kept as an integer
    let offDayWork = 0;
    let placementDays = 0;

    for (const date of monthDays(month)) {
        if (!start || date < start || (end && date > end)) continue; // outside the placement's dates
        placementDays += 1;
        const status = byDate.get(date) || null;
        if (offDays.has(weekdayOf(date))) {
            // contract weekly off day: not a working day; work on it is not billed
            if (status === 'PRESENT' || status === 'HALF_DAY') offDayWork += 1;
            continue;
        }
        if (status === 'HOLIDAY') {
            counts.HOLIDAY += 1; // holiday: not a working day
            continue;
        }
        workingDays += 1;
        if (!status) {
            unmarkedDates.push(date);
            continue;
        }
        if (status in counts) counts[status] += 1;
        halfUnits += Math.round((BILLABLE_WEIGHT[status] || 0) * 2);
    }

    return {
        workingDays,
        billableDays: halfUnits / 2,
        unmarkedDays: unmarkedDates.length,
        unmarkedDates,
        counts,
        offDayWork,
        placementDays,
    };
}

/**
 * The amount of a calculated invoice line (product plan section 3), rounded to 2 decimals:
 *   DAILY   -> rate × billableDays
 *   MONTHLY -> rate × billableDays ÷ workingDays (0 when there are no working days)
 * Example: Daily 500 × 19 = 9500; Monthly 10000 with 19 of 20 days = 9500.
 */
export function lineAmount({ rateType, rate, workingDays, billableDays }) {
    const r = Number(rate) || 0;
    if (rateType === 'MONTHLY') return workingDays > 0 ? round2((r * billableDays) / workingDays) : 0;
    return round2(r * billableDays);
}

/** 19 -> "19", 19.5 -> "19.5" (billable days are multiples of 0.5). */
export function formatDays(n) {
    const num = Number(n) || 0;
    return Number.isInteger(num) ? String(num) : num.toFixed(1);
}
