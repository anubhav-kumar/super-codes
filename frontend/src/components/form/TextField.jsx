import Field, { inputClasses } from './Field.jsx';

/**
 * Text, email, tel or number input with label, hint and error.
 * onChange(value, event) gets the input's string value.
 */
export default function TextField({
    label,
    name,
    value,
    onChange,
    onBlur,
    error,
    hint,
    type = 'text',
    required = false,
    inputMode,
    autoComplete,
    disabled = false,
    maxLength,
    placeholder,
    className = '',
    inputClassName = '',
    min,
    max,
    suffix,
    ...rest
}) {
    return (
        <Field label={label} hint={hint} error={error} required={required} className={className}>
            {({ inputId, describedBy, invalid }) => {
                const input = (
                    <input
                        id={inputId}
                        name={name}
                        type={type}
                        value={value ?? ''}
                        onChange={(e) => onChange && onChange(e.target.value, e)}
                        onBlur={onBlur}
                        required={required}
                        inputMode={inputMode}
                        autoComplete={autoComplete}
                        disabled={disabled}
                        maxLength={maxLength}
                        placeholder={placeholder}
                        min={min}
                        max={max}
                        aria-invalid={invalid || undefined}
                        aria-describedby={describedBy}
                        className={inputClasses(invalid, `${suffix ? 'pr-16' : ''} ${inputClassName}`)}
                        {...rest}
                    />
                );
                if (!suffix) return input;
                return (
                    <div className="relative">
                        {input}
                        <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-sm font-medium text-ink-muted">
                            {suffix}
                        </span>
                    </div>
                );
            }}
        </Field>
    );
}
