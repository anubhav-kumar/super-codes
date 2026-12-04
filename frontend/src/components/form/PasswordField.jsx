import { useState } from 'react';
import Field, { inputClasses } from './Field.jsx';

/** Password input with Show and Hide. Same props as TextField. */
export default function PasswordField({
    label,
    name,
    value,
    onChange,
    onBlur,
    error,
    hint,
    required = false,
    autoComplete = 'current-password',
    disabled = false,
    maxLength = 128,
    className = '',
    ...rest
}) {
    const [shown, setShown] = useState(false);
    return (
        <Field label={label} hint={hint} error={error} required={required} className={className}>
            {({ inputId, describedBy, invalid }) => (
                <div className="relative">
                    <input
                        id={inputId}
                        name={name}
                        type={shown ? 'text' : 'password'}
                        value={value ?? ''}
                        onChange={(e) => onChange && onChange(e.target.value, e)}
                        onBlur={onBlur}
                        required={required}
                        autoComplete={autoComplete}
                        disabled={disabled}
                        maxLength={maxLength}
                        autoCapitalize="none"
                        spellCheck={false}
                        aria-invalid={invalid || undefined}
                        aria-describedby={describedBy}
                        className={inputClasses(invalid, 'pr-16')}
                        {...rest}
                    />
                    <button
                        type="button"
                        onClick={() => setShown((s) => !s)}
                        disabled={disabled}
                        aria-pressed={shown}
                        className="absolute inset-y-0 right-0 flex min-w-14 items-center justify-center px-3 text-sm font-semibold text-primary-600 hover:text-primary-700 disabled:text-ink-muted"
                    >
                        {shown ? 'Hide' : 'Show'}
                    </button>
                </div>
            )}
        </Field>
    );
}
