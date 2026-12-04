import { DEFAULT_WEEKLY_OFF_DAYS, JS_DAY_TO_CODE, WEEKDAYS } from '../components/contracts/WeekdayPicker.jsx';
import { summarizePlacement } from './billing.js';

/**
 * Attendance helpers (frontend plan section 6, P-07). Days are YYYY-MM-DD strings, which compare correctly as text.
 * Tailwind cannot see built class names, so every status maps to full class strings here.
 */

export const STATUSES = [
    { value: 'PRESENT', label: 'Present', short: 'P', cell: 'bg-att-present text-white', dot: 'bg-att-present' },
    { value: 'HALF_DAY', label: 'Half day', short: '½', cell: 'bg-att-half text-ink', dot: 'bg-att-half' },
    { value: 'ABSENT', label: 'Absent', short: 'A', cell: 'bg-att-absent text-white', dot: 'bg-att-absent' },
    { value: 'PAID_LEAVE', label: 'Paid leave', short: 'PL', cell: 'bg-att-paid-leave text-white', dot: 'bg-att-paid-leave' },
    {
        value: 'UNPAID_LEAVE',
        label: 'Unpaid leave',
        short: 'UL',
        cell: 'bg-att-unpaid-leave text-white',
        dot: 'bg-att-unpaid-leave',
    },
    { value: 'HOLIDAY', label: 'Holiday', short: 'H', cell: 'bg-att-holiday text-white', dot: 'bg-att-holiday' },
    { value: 'WEEKLY_OFF', label: 'Weekly off', short: 'Off', cell: 'bg-att-weekly-off text-ink', dot: 'bg-att-weekly-off' },
];

export const STATUS_BY_VALUE = Object.fromEntries(STATUSES.map((s) => [s.value, s]));

/** A contract weekly off day with no entry: shown as "Off" in a light style (implied, not stored). */
export const IMPLIED_OFF_CELL = 'bg-att-weekly-off/15 text-ink-muted';
/** A day with no entry: white with a dashed border. */
export const UNMARKED_CELL = 'border border-dashed border-line bg-surface text-ink-muted';
/** A day outside the placement's dates: hatched gray, not tappable. */
export const OUTSIDE_CELL =
    'bg-canvas bg-[repeating-linear-gradient(135deg,var(--color-line)_0,var(--color-line)_1px,transparent_1px,transparent_6px)]';

export const NOTE_MAX = 200;

/** 'PRESENT' -> "Present". Unknown values are shown as they are; no status -> "Unmarked". */
export function statusLabel(status) {
    if (!status) return 'Unmarked';
    return (STATUS_BY_VALUE[status] && STATUS_BY_VALUE[status].label) || status;
}

/** The key of one cell in the sheet's maps. */
export const cellKey = (placementId, date) => `${placementId}|${date}`;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export const isMonth = (value) => typeof value === 'string' && MONTH_RE.test(value);

/** "2026-12-04" -> 'FRI', using the shared weekday mapping. Built from the numbers, never from toISOString(). */
export function weekdayCode(date) {
    const m = DATE_RE.exec(date || '');
    if (!m) return null;
    return JS_DAY_TO_CODE[new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()];
}

const LABEL_BY_CODE = Object.fromEntries(WEEKDAYS.map((d) => [d.code, d.label]));

/** "2026-12-04" -> "Fri". */
export const weekdayShort = (date) => LABEL_BY_CODE[weekdayCode(date)] || '';

/** "2026-12-04" -> "F" (month grid header). */
export const weekdayInitial = (date) => weekdayShort(date).charAt(0);

/** "2026-12-04" -> "4". */
export const dayNumber = (date) => String(Number(String(date).slice(8, 10)));

/** True when `date` is inside the placement's start and end dates (end null = open). */
export function isInPlacement(placement, date) {
    if (!placement || !placement.startDate || date < placement.startDate) return false;
    return !placement.endDate || date <= placement.endDate;
}

/** The placement's contract weekly off days (the contract default when the sheet does not carry them). */
export function weeklyOffDays(placement) {
    return placement && Array.isArray(placement.weeklyOffDays) ? placement.weeklyOffDays : DEFAULT_WEEKLY_OFF_DAYS;
}

/** True when `date` is one of the contract's weekly off days. */
export function isWeeklyOff(placement, date) {
    return weeklyOffDays(placement).includes(weekdayCode(date));
}

/** True for an outbox item of "Mark remaining as Present" (F-29): a FILL_UNMARKED batch of many days. */
export const isFillItem = (item) => Boolean(item && item.meta && item.meta.op === 'fill');

/** True for an outbox item of "Mark as holiday for all" (F-30): an OVERWRITE batch, one day for many placements. */
export const isHolidayItem = (item) => Boolean(item && item.meta && item.meta.op === 'holiday');

/** True for any batch outbox item (F-29 fill, F-30 holiday). A later single-day change never drops one. */
export const isBatchItem = (item) => isFillItem(item) || isHolidayItem(item);

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * How a failed or pending batch is named in the UI, from its op and its days:
 *   fill    -> "Mark remaining as Present" / "14 days"
 *   holiday -> "Holiday for all on 2026-12-25" / "6 employees"
 */
export function batchName(op, date) {
    return op === 'holiday' ? `Holiday for all${date ? ` on ${date}` : ''}` : 'Mark remaining as Present';
}
export const batchSize = (op, n) => (op === 'holiday' ? plural(n, 'employee', 'employees') : plural(n, 'day', 'days'));

/**
 * "Mark as holiday for all" (F-30) on `date`: every placement active that day, each with its merged cell
 * (server data plus this device's unsynced changes), split into
 *   targets      [placement]                       every placement active on the date (one batch entry each)
 *   conflicts    [{ placement, cell }]             those with a status other than Holiday (pending or failed included)
 *   alreadyHoliday  number of targets already Holiday
 */
export function holidayPlan({ placements, cells, date }) {
    const targets = [];
    const conflicts = [];
    let alreadyHoliday = 0;
    if (!date) return { targets, conflicts, alreadyHoliday };
    for (const p of placements) {
        if (!isInPlacement(p, date)) continue;
        targets.push(p);
        const cell = cells.get(cellKey(p.placementId, date));
        if (!cell || !cell.status) continue;
        if (cell.status === 'HOLIDAY') alreadyHoliday += 1;
        else conflicts.push({ placement: p, cell });
    }
    return { targets, conflicts, alreadyHoliday };
}

/** The note of a Holiday already on `date` (merged view), to prefill "Mark as holiday for all". */
export function existingHolidayNote({ placements, cells, date }) {
    for (const p of placements) {
        const cell = cells.get(cellKey(p.placementId, date));
        if (cell && cell.status === 'HOLIDAY' && cell.note) return cell.note;
    }
    return '';
}

/**
 * The default "Up to" day of "Mark remaining as Present" (F-29): today in the current month, the month's last
 * day in a past month. A future month also defaults to its last day (the sheet warns that the days are ahead).
 */
export function defaultFillUpTo(days, today) {
    if (days.includes(today)) return today;
    return days[days.length - 1];
}

/**
 * The days "Mark remaining as Present" fills (F-29), in placement order, then date order:
 * every day of `days` up to `upTo` that is inside the placement's dates, is not a contract weekly off day, and has
 * no status in the merged view (`cells`: server data plus this device's unsynced changes, so a pending change counts
 * as a status, and a pending Clear counts as Unmarked). Holidays are entries, so they are never filled.
 *   -> [{ placementId, date }]
 */
export function remainingWorkingCells({ placements, days, cells, upTo }) {
    const out = [];
    if (!upTo) return out;
    for (const p of placements) {
        for (const date of days) {
            if (date > upTo) break;
            if (!isInPlacement(p, date) || isWeeklyOff(p, date)) continue;
            const cell = cells.get(cellKey(p.placementId, date));
            if (cell && cell.status) continue;
            out.push({ placementId: p.placementId, date });
        }
    }
    return out;
}

/**
 * The monthly summary of the sheet (F-31): utils/billing.js run per placement on the merged view (`cells`: server
 * data plus this device's unsynced changes, so pending and failed changes count, and a pending Clear is Unmarked).
 * Weekly off days are the same as the sheet shows (weeklyOffDays(), the contract default when the field is missing).
 *   -> {
 *        rows: [{ placement, summary, pending, failed }],   summary from summarizePlacement(); pending / failed are
 *                                                           this placement's unsynced days in the month
 *        unmarkedDays,       Unmarked working days of all placements
 *        unmarkedEmployees,  employees (by employeeId, else placement) with at least one
 *      }
 */
export function sheetSummary({ placements, month, days, cells }) {
    const rows = [];
    const withUnmarked = new Set();
    let unmarkedDays = 0;
    for (const p of placements) {
        const entries = new Map();
        let pending = 0;
        let failed = 0;
        for (const date of days) {
            const cell = cells.get(cellKey(p.placementId, date));
            if (!cell) continue;
            if (cell.status) entries.set(date, cell.status);
            if (cell.sync === 'pending') pending += 1;
            else if (cell.sync === 'failed') failed += 1;
        }
        const summary = summarizePlacement({ placement: p, month, entries, weeklyOffDays: weeklyOffDays(p) });
        if (summary.unmarkedDays > 0) {
            unmarkedDays += summary.unmarkedDays;
            withUnmarked.add(p.employeeId || p.placementId);
        }
        rows.push({ placement: p, summary, pending, failed });
    }
    return { rows, unmarkedDays, unmarkedEmployees: withUnmarked.size };
}

/** "Ravi Kumar · EMP-001" */
export function employeeLabel(placement) {
    return [placement.employeeName || 'Unknown employee', placement.employeeCode].filter(Boolean).join(' · ');
}

const RECENT_CLIENT_KEY = 'ci.attendance.recentClient';
const ROTATE_HINT_KEY = 'ci.attendance.rotateHintSeen';

function readLocal(key) {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeLocal(key, value) {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        // storage full or blocked: nothing to remember
    }
}

/** The client whose sheet was opened last on this device (pinned as "Recent" on /attendance). */
export const getRecentClientId = () => readLocal(RECENT_CLIENT_KEY);
export const setRecentClientId = (clientId) => writeLocal(RECENT_CLIENT_KEY, clientId);

/** "Turn your phone for a wider view" is shown once per device. */
export const rotateHintSeen = () => readLocal(ROTATE_HINT_KEY) === '1';
export const markRotateHintSeen = () => writeLocal(ROTATE_HINT_KEY, '1');

/** Cells of unsynced attendance changes per client: Map clientId -> { pending, failed }. */
export function waitingByClient(outboxItems) {
    const map = new Map();
    for (const item of outboxItems || []) {
        const meta = item.meta;
        if (!meta || meta.kind !== 'attendance' || !meta.clientId) continue;
        const entry = map.get(meta.clientId) || { pending: 0, failed: 0 };
        const n = Array.isArray(meta.cells) ? meta.cells.length : 0;
        if (item.status === 'failed') entry.failed += n;
        else entry.pending += n;
        map.set(meta.clientId, entry);
    }
    return map;
}
