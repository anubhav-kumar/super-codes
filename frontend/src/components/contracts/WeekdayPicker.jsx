import { useId } from 'react';

/**
 * Weekday encoding, in one place (frontend plan section 6, P-06 "Easy to get wrong").
 * The API uses the codes MON..SUN. JavaScript's Date#getDay() has Sunday = 0, so convert with JS_DAY_TO_CODE.
 * P-07 imports these too.
 */
export const WEEKDAYS = [
    { code: 'MON', label: 'Mon', name: 'Monday', jsDay: 1 },
    { code: 'TUE', label: 'Tue', name: 'Tuesday', jsDay: 2 },
    { code: 'WED', label: 'Wed', name: 'Wednesday', jsDay: 3 },
    { code: 'THU', label: 'Thu', name: 'Thursday', jsDay: 4 },
    { code: 'FRI', label: 'Fri', name: 'Friday', jsDay: 5 },
    { code: 'SAT', label: 'Sat', name: 'Saturday', jsDay: 6 },
    { code: 'SUN', label: 'Sun', name: 'Sunday', jsDay: 0 },
];

/** JS_DAY_TO_CODE[date.getDay()] -> 'MON'..'SUN'. */
export const JS_DAY_TO_CODE = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** Default weekly off days of a new contract. */
export const DEFAULT_WEEKLY_OFF_DAYS = ['SAT', 'SUN'];

const ORDER = Object.fromEntries(WEEKDAYS.map((d, i) => [d.code, i]));
const BY_CODE = Object.fromEntries(WEEKDAYS.map((d) => [d.code, d]));

/** Known codes only, without duplicates, Monday first. */
export function sortWeekdays(codes) {
    return [...new Set((codes || []).filter((c) => c in ORDER))].sort((a, b) => ORDER[a] - ORDER[b]);
}

/** ['SUN', 'SAT'] -> "Sat, Sun". No days -> "None". */
export function formatWeekdays(codes) {
    const sorted = sortWeekdays(codes);
    return sorted.length ? sorted.map((c) => BY_CODE[c].label).join(', ') : 'None';
}

/**
 * Seven toggle chips, Mon to Sun.
 *   value     array of codes ('MON'..'SUN')
 *   onChange  onChange(nextCodes, event): Monday-first, no duplicates
 *   label, hint, error, disabled, className
 */
export default function WeekdayPicker({ label, value, onChange, hint, error, disabled = false, className = '' }) {
    const id = useId();
    const hintId = `${id}-hint`;
    const errorId = `${id}-error`;
    const selected = new Set(value || []);
    const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

    const toggle = (code, event) => {
        if (!onChange) return;
        const next = selected.has(code) ? [...selected].filter((c) => c !== code) : [...selected, code];
        onChange(sortWeekdays(next), event);
    };

    return (
        <fieldset className={className} aria-describedby={describedBy} aria-invalid={error ? true : undefined}>
            {label && <legend className="mb-1 block text-sm font-medium text-ink">{label}</legend>}
            <div className="grid grid-cols-7 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
                {WEEKDAYS.map((d) => {
                    const on = selected.has(d.code);
                    return (
                        <button
                            key={d.code}
                            type="button"
                            aria-pressed={on}
                            aria-label={d.name}
                            title={d.name}
                            disabled={disabled}
                            onClick={(e) => toggle(d.code, e)}
                            className={[
                                'h-11 min-w-0 rounded-md border text-sm font-medium transition-colors sm:w-14',
                                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500',
                                'disabled:cursor-not-allowed disabled:opacity-60',
                                on
                                    ? 'border-primary-600 bg-primary-600 text-white hover:bg-primary-700'
                                    : `bg-surface text-ink hover:bg-canvas ${error ? 'border-danger-600' : 'border-line'}`,
                            ].join(' ')}
                        >
                            {d.label}
                        </button>
                    );
                })}
            </div>
            {error && (
                <p id={errorId} className="mt-1 text-sm text-danger-700">
                    {error}
                </p>
            )}
            {hint && (
                <p id={hintId} className="mt-1 text-sm text-ink-muted">
                    {hint}
                </p>
            )}
        </fieldset>
    );
}
