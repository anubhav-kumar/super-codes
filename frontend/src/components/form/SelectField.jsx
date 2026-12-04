import { ChevronDown } from 'lucide-react';
import Field, { inputClasses } from './Field.jsx';

/**
 * Native select. options: [{ value, label, disabled }]. `groups` ([{ label, options }]) renders <optgroup>s
 * after `options`. onChange(value, event).
 */
export default function SelectField({
    label,
    name,
    value,
    onChange,
    onBlur,
    options = [],
    groups,
    placeholder,
    error,
    hint,
    required = false,
    disabled = false,
    className = '',
    labelHidden = false,
    ...rest
}) {
    return (
        <Field label={label} hint={hint} error={error} required={required} className={className} labelHidden={labelHidden}>
            {({ inputId, describedBy, invalid }) => (
                <div className="relative">
                    <select
                        id={inputId}
                        name={name}
                        value={value ?? ''}
                        onChange={(e) => onChange && onChange(e.target.value, e)}
                        onBlur={onBlur}
                        required={required}
                        disabled={disabled}
                        aria-invalid={invalid || undefined}
                        aria-describedby={describedBy}
                        className={inputClasses(invalid, 'appearance-none pr-10')}
                        {...rest}
                    >
                        {placeholder !== undefined && (
                            <option value="" disabled={required}>
                                {placeholder}
                            </option>
                        )}
                        {options.map((o) => (
                            <option key={o.value} value={o.value} disabled={o.disabled}>
                                {o.label}
                            </option>
                        ))}
                        {(groups || []).map((g) => (
                            <optgroup key={g.label} label={g.label}>
                                {g.options.map((o) => (
                                    <option key={`${g.label}-${o.value}`} value={o.value} disabled={o.disabled}>
                                        {o.label}
                                    </option>
                                ))}
                            </optgroup>
                        ))}
                    </select>
                    <ChevronDown
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    />
                </div>
            )}
        </Field>
    );
}
