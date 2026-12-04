import { useId } from 'react';

/**
 * Shared field frame: label above, hint below, error below in red.
 * `children(ids)` renders the control with the ids for aria wiring:
 *   { inputId, describedBy, invalid }
 */
export default function Field({ label, hint, error, required = false, className = '', children, labelHidden = false }) {
    const inputId = useId();
    const hintId = `${inputId}-hint`;
    const errorId = `${inputId}-error`;
    const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

    return (
        <div className={className}>
            {label && (
                <label htmlFor={inputId} className={labelHidden ? 'sr-only' : 'mb-1 block text-sm font-medium text-ink'}>
                    {label}
                    {required && (
                        <span aria-hidden="true" className="text-danger-600">
                            {' '}
                            *
                        </span>
                    )}
                </label>
            )}
            {children({ inputId, describedBy, invalid: Boolean(error) })}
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
        </div>
    );
}

/** Classes shared by text-like inputs and selects. */
export const inputClasses = (invalid, extra = '') =>
    [
        'block h-11 w-full rounded-md border bg-surface px-3 text-base text-ink placeholder:text-ink-muted/70',
        'focus:outline-2 focus:outline-offset-0 focus:outline-primary-500 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-muted',
        invalid ? 'border-danger-600' : 'border-line',
        extra,
    ].join(' ');
