import Field from './Field.jsx';

/** Multi-line text (address, notes). onChange(value, event). */
export default function TextArea({
    label,
    name,
    value,
    onChange,
    onBlur,
    error,
    hint,
    required = false,
    disabled = false,
    maxLength,
    rows = 3,
    placeholder,
    className = '',
    ...rest
}) {
    return (
        <Field label={label} hint={hint} error={error} required={required} className={className}>
            {({ inputId, describedBy, invalid }) => (
                <textarea
                    id={inputId}
                    name={name}
                    value={value ?? ''}
                    onChange={(e) => onChange && onChange(e.target.value, e)}
                    onBlur={onBlur}
                    required={required}
                    disabled={disabled}
                    maxLength={maxLength}
                    rows={rows}
                    placeholder={placeholder}
                    aria-invalid={invalid || undefined}
                    aria-describedby={describedBy}
                    className={[
                        'block w-full rounded-md border bg-surface px-3 py-2.5 text-base text-ink placeholder:text-ink-muted/70',
                        'focus:outline-2 focus:outline-offset-0 focus:outline-primary-500 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-ink-muted',
                        invalid ? 'border-danger-600' : 'border-line',
                    ].join(' ')}
                    {...rest}
                />
            )}
        </Field>
    );
}
