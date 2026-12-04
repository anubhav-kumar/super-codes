import { formatMoney } from '../../utils/format.js';

/** "SGD 9,500.00" with tabular figures. Add className="block text-right" in table cells. */
export default function Money({ amount, currency, className = '' }) {
    return <span className={`tabular-nums whitespace-nowrap ${className}`}>{formatMoney(amount, currency) || '–'}</span>;
}
