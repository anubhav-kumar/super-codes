/**
 * Field checks (frontend plan section 5, "Validation messages").
 * Each returns the message to show, or null when the value is fine.
 * Except for `required` / `requiredChoice`, an empty value passes: combine with `required` when needed.
 */
const isEmpty = (value) =>
    value === null || value === undefined || (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0);

const article = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

/** Required text: "Enter the employee code". */
export function required(value, fieldLabel) {
    return isEmpty(value) ? `Enter the ${String(fieldLabel).toLowerCase()}` : null;
}

/** Required choice: "Choose a country". */
export function requiredChoice(value, fieldLabel) {
    const label = String(fieldLabel).toLowerCase();
    return isEmpty(value) ? `Choose ${article(label)} ${label}` : null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value) {
    if (isEmpty(value)) return null;
    return EMAIL_RE.test(String(value).trim()) ? null : 'Enter a valid email address';
}

/** Password length: "Use at least 8 characters". */
export function minLength(value, min = 8) {
    if (isEmpty(value)) return null;
    return String(value).length >= min ? null : `Use at least ${min} characters`;
}

/** Note length: "Keep the note under 200 characters". */
export function maxLength(value, max, fieldLabel = 'note') {
    if (isEmpty(value)) return null;
    return String(value).length <= max ? null : `Keep the ${String(fieldLabel).toLowerCase()} under ${max} characters`;
}

/** Password confirmation: "Passwords do not match". */
export function passwordsMatch(password, confirmation) {
    if (isEmpty(confirmation)) return null;
    return password === confirmation ? null : 'Passwords do not match';
}

/**
 * Whole number in a range.
 *   isIntInRange(v, { min: 1 })                      -> "Enter a whole number of at least 1"
 *   isIntInRange(v, { min: 0, max: 365, unit: 'days' }) -> "Enter a whole number of days from 0 to 365"
 */
export function isIntInRange(value, { min, max, unit, message } = {}) {
    if (isEmpty(value)) return null;
    const text = String(value).trim();
    const n = Number(text);
    const ok =
        /^-?\d+$/.test(text) && Number.isSafeInteger(n) && (min === undefined || n >= min) && (max === undefined || n <= max);
    if (ok) return null;
    if (message) return message;
    const of = unit ? ` of ${unit}` : '';
    if (max === undefined) return `Enter a whole number${of} of at least ${min ?? 0}`;
    if (min === undefined) return `Enter a whole number${of} of at most ${max}`;
    return `Enter a whole number${of} from ${min} to ${max}`;
}

/**
 * Decimal number in a range, with at most `places` decimals.
 *   isDecimalInRange(v, { min: 0, max: 100, kind: 'percentage' }) -> "Enter a percentage from 0 to 100"
 *   isDecimalInRange(v, { min: 0, exclusiveMin: true })            -> "Enter an amount greater than 0"
 */
export function isDecimalInRange(
    value,
    { min, max, exclusiveMin = false, places = 2, kind = 'amount', message } = {}
) {
    if (isEmpty(value)) return null;
    const text = String(value).trim();
    const n = Number(text);
    const decimals = text.includes('.') ? text.split('.')[1].length : 0;
    const ok =
        /^-?\d+(\.\d+)?$/.test(text) &&
        Number.isFinite(n) &&
        decimals <= places &&
        (min === undefined || (exclusiveMin ? n > min : n >= min)) &&
        (max === undefined || n <= max);
    if (ok) return null;
    if (message) return message;
    if (/^-?\d+(\.\d+)?$/.test(text) && decimals > places) return `Use at most ${places} decimal places`;
    const noun = kind === 'percentage' ? 'a percentage' : kind === 'number' ? 'a number' : 'an amount';
    if (exclusiveMin && max === undefined) return `Enter ${noun} greater than ${min}`;
    if (max === undefined) return `Enter ${noun} of at least ${min ?? 0}`;
    if (min === undefined) return `Enter ${noun} of at most ${max}`;
    return `Enter ${noun} from ${min} to ${max}`;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** "Enter a hex color like #1E40AF". */
export function isHexColor(value) {
    if (isEmpty(value)) return null;
    return HEX_RE.test(String(value).trim()) ? null : 'Enter a hex color like #1E40AF';
}

/**
 * YYYY-MM-DD `date` must not be before `bound`.
 * Default message: "End date can't be before the start date". Pass `message` for other bounds,
 * e.g. "Start date can't be before the contract start (2026-01-01)".
 */
export function isDateOnOrAfter(date, bound, message = "End date can't be before the start date") {
    if (isEmpty(date) || isEmpty(bound)) return null;
    return date >= bound ? null : message;
}

/** YYYY-MM-DD `date` must not be after `bound`, e.g. "End date can't be after the contract end (2026-12-31)". */
export function isDateOnOrBefore(date, bound, message) {
    if (isEmpty(date) || isEmpty(bound)) return null;
    return date <= bound ? null : message || `Date can't be after ${bound}`;
}

/** Runs checks in order and returns the first message, or null. */
export function firstError(...messages) {
    return messages.find((m) => m) || null;
}
