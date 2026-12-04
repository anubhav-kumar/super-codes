/**
 * Display formats (frontend plan section 1, "Tone of UI text"):
 * dates YYYY-MM-DD, months YYYY-MM, 24-hour times, money as "SGD 9,500.00".
 * Day strings are always built from year, month and day numbers in the device's local
 * time. Never use toISOString() for a day: SGT midnight is the previous day in UTC.
 */
const pad = (n) => String(n).padStart(2, '0');

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;
const WEEKDAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const toDate = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const d = value instanceof Date ? value : new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
};

const localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Formats a date/ISO string in the device's local time as YYYY-MM-DD HH:mm:ss (24-hour). */
export function formatDateTime(value, { seconds = true } = {}) {
    const d = toDate(value);
    if (!d) return '';
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}${seconds ? `:${pad(d.getSeconds())}` : ''}`;
    return `${localDay(d)} ${time}`;
}

/** "2026-12-04". A YYYY-MM-DD string is returned as is; a Date or ISO time uses the local date. */
export function formatDate(value) {
    if (typeof value === 'string' && DATE_RE.test(value)) return value;
    const d = toDate(value);
    return d ? localDay(d) : '';
}

/** "2026-12". A YYYY-MM string is returned as is. */
export function formatMonth(value) {
    if (typeof value === 'string' && MONTH_RE.test(value)) return value;
    const d = toDate(value);
    return d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}` : '';
}

const numberFormats = new Map();
function numberFormat(decimals) {
    if (!numberFormats.has(decimals)) {
        numberFormats.set(
            decimals,
            new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
        );
    }
    return numberFormats.get(decimals);
}

/** 9500 -> "9,500.00" with `decimals` fraction digits. Empty for null or a non-number. */
export function formatNumber(n, decimals = 0) {
    if (n === null || n === undefined || n === '') return '';
    const num = Number(n);
    if (!Number.isFinite(num)) return '';
    return numberFormat(decimals).format(num);
}

/** (9500, 'SGD') -> "SGD 9,500.00". Always 2 decimals, as the API stores money. */
export function formatMoney(amount, currency) {
    const n = formatNumber(amount, 2);
    if (!n) return '';
    return currency ? `${currency} ${n}` : n;
}

/** Today's date on this device, YYYY-MM-DD. */
export const todayIso = () => localDay(new Date());

/** This month on this device, YYYY-MM. */
export const currentMonth = () => todayIso().slice(0, 7);

/** Every YYYY-MM-DD day of a YYYY-MM month, in order. */
export function monthDays(month) {
    const m = MONTH_RE.exec(month || '');
    if (!m) return [];
    const year = Number(m[1]);
    const mon = Number(m[2]);
    const count = new Date(Date.UTC(year, mon, 0)).getUTCDate();
    const days = [];
    for (let d = 1; d <= count; d += 1) days.push(`${m[1]}-${m[2]}-${pad(d)}`);
    return days;
}

/** ("2026-12", 1) -> "2027-01". */
export function shiftMonth(month, delta) {
    const m = MONTH_RE.exec(month || '');
    if (!m) return month;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

function dayIndex(date) {
    const m = DATE_RE.exec(date || '');
    if (!m) return -1;
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
}

/** "2026-12-04" -> "FRI": the weekday code used by the API (MON..SUN). Null for an invalid date. */
export function weekdayOf(date) {
    const i = dayIndex(date);
    return i < 0 ? null : WEEKDAY_CODES[i];
}

/** "2026-12-04" -> "Fri". */
export function weekdayLabel(date) {
    const i = dayIndex(date);
    return i < 0 ? '' : WEEKDAY_LABELS[i];
}
