import TextField from './TextField.jsx';

const pattern = (allowNegative) => (allowNegative ? /^-?\d*(\.\d{0,2})?$/ : /^\d*(\.\d{0,2})?$/);

/**
 * Decimal amount (at most 2 decimals) with the currency code shown as a suffix.
 * The value stays a string while typing; parse it with Number() when saving. onChange(value).
 */
export default function MoneyField({ value, onChange, currency, allowNegative = false, ...rest }) {
    const re = pattern(allowNegative);
    return (
        <TextField
            {...rest}
            value={value}
            inputMode="decimal"
            autoComplete="off"
            suffix={currency || undefined}
            inputClassName="tabular-nums"
            onChange={(next, event) => {
                const cleaned = next.replace(/,/g, '').trim();
                if (re.test(cleaned) && onChange) onChange(cleaned, event);
            }}
        />
    );
}
