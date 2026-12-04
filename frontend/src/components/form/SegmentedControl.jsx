/**
 * Two to four options in one row (status filters, rate type, Day and Month view).
 * options: [{ value, label }]. onChange(value). `label` names the group for screen readers.
 */
export default function SegmentedControl({ options, value, onChange, label, className = '', disabled = false }) {
    return (
        <div role="radiogroup" aria-label={label} className={`inline-flex rounded-md bg-line/60 p-1 ${className}`}>
            {options.map((o) => {
                const selected = o.value === value;
                return (
                    <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={disabled}
                        onClick={() => !selected && onChange && onChange(o.value)}
                        className={[
                            'min-h-9 flex-1 rounded-sm px-3 text-sm font-medium whitespace-nowrap transition-colors',
                            selected ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
                            'disabled:cursor-not-allowed disabled:opacity-60',
                        ].join(' ')}
                    >
                        {o.label}
                    </button>
                );
            })}
        </div>
    );
}
