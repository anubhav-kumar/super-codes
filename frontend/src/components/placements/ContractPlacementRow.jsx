import { Link } from 'react-router-dom';
import { formatMoney } from '../../utils/format.js';
import { placementBadge, rateTypeLabel } from '../../utils/placements.js';
import { contractDates } from '../contracts/contractList.js';
import StatusBadge from '../ui/StatusBadge.jsx';

const LINK = 'text-primary-600 underline-offset-2 hover:text-primary-700 hover:underline';

/**
 * One placement on contract details (F-23). Put rows in a <ul className="divide-y divide-line"> inside a Card
 * with padded={false}.
 *   placement  the API Placement
 *   currency   fallback currency when the placement has none (the contract's)
 *   today      YYYY-MM-DD, for the Ended / Upcoming badge
 *   action     optional trailing node. F-26 (edit or end placement) puts its control for this row here.
 * The employee name links to the employee. A missing employee (employeeName null) shows "Unknown employee".
 */
export default function ContractPlacementRow({ placement, currency, today, action }) {
    const badge = placementBadge(placement, today);
    const name = placement.employeeName || 'Unknown employee';
    const rate = formatMoney(placement.rateAmount, placement.currency || currency);
    const rateLine = [rateTypeLabel(placement.rateType), rate].filter(Boolean).join(' · ');

    return (
        <li className="flex min-h-11 items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1 space-y-0.5">
                <p className="flex min-w-0 items-baseline gap-2">
                    {placement.employeeId && placement.employeeName ? (
                        <Link
                            to={`/employees/${encodeURIComponent(placement.employeeId)}`}
                            className={`truncate text-sm font-medium sm:text-base ${LINK}`}
                        >
                            {name}
                        </Link>
                    ) : (
                        <span className="truncate text-sm font-medium text-ink-muted sm:text-base">{name}</span>
                    )}
                    {placement.employeeCode && (
                        <span className="shrink-0 text-xs text-ink-muted">{placement.employeeCode}</span>
                    )}
                </p>
                {placement.role && <p className="truncate text-sm text-ink">{placement.role}</p>}
                {rateLine && <p className="text-sm text-ink-muted tabular-nums">{rateLine}</p>}
                <p className="text-xs text-ink-muted tabular-nums">{contractDates(placement)}</p>
            </div>
            {(badge || action) && (
                <div className="flex shrink-0 flex-col items-end gap-2">
                    {badge && <StatusBadge label={badge.label} tone={badge.tone} />}
                    {action}
                </div>
            )}
        </li>
    );
}
