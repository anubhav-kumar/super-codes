import { useState } from 'react';

/** A bank account number shown as "•••• 1234" with Show and Hide. */
export default function MaskedValue({ value, visibleChars = 4 }) {
    const [shown, setShown] = useState(false);
    if (value === null || value === undefined || value === '') return '–';
    const text = String(value);
    const masked = text.length > visibleChars ? `•••• ${text.slice(-visibleChars)}` : text;
    return (
        <span className="inline-flex flex-wrap items-center gap-2">
            <span className="tabular-nums">{shown ? text : masked}</span>
            {text.length > visibleChars && (
                <button
                    type="button"
                    onClick={() => setShown((s) => !s)}
                    className="text-xs font-semibold text-primary-600 hover:text-primary-700"
                >
                    {shown ? 'Hide' : 'Show'}
                </button>
            )}
        </span>
    );
}
