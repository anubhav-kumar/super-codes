import { Briefcase, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { listEmployeePlacements } from '../../api/placements.js';
import useResource from '../../hooks/useResource.js';
import { formatMoney, todayIso } from '../../utils/format.js';
import { currentFirst, isCurrent, isEnded, placementBadge, rateTypeLabel } from '../../utils/placements.js';
import { contractDates } from '../contracts/contractList.js';
import StaleDataNotice from '../offline/StaleDataNotice.jsx';
import UnavailableOffline from '../state/UnavailableOffline.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';

/**
 * Placements section on employee details (F-27), registered in EMPLOYEE_DETAIL_SECTIONS (src/sections.js, P-06,
 * order 20, after P-05's salary at 10). Gets `{ employee }` from the page. Loads every placement of the employee
 * and lists current ones first, then the others (upcoming, then ended), each newest start first, using the device's
 * today. Each row shows client, contract reference, role, rate type and rate, and dates, and links to its contract.
 * Read only. Handles its own loading, stale (cached), unavailable-offline and error states inside the card.
 */
export default function EmployeePlacementsSection({ employee }) {
    const employeeId = employee && employee.id;
    const resource = useResource(({ signal }) => listEmployeePlacements(employeeId, { signal }), [employeeId], {
        enabled: Boolean(employeeId),
    });
    const today = todayIso();
    const items = resource.data && resource.data.items;
    const placements = useMemo(() => currentFirst(items, today), [items, today]);
    const currentCount = placements.filter((p) => isCurrent(p, today)).length;
    const title =
        resource.status === 'loaded' && placements.length ? `Placements · ${currentCount} current` : 'Placements';

    return (
        <Card title={title} padded={false}>
            <SectionBody resource={resource} placements={placements} today={today} />
        </Card>
    );
}

function SectionBody({ resource, placements, today }) {
    const { status, fromCache, fetchedAt, error, reload } = resource;

    if (status === 'loading') {
        return (
            <div className="p-4">
                <Skeleton lines={3} />
            </div>
        );
    }
    if (status === 'unavailable') {
        return (
            <div className="p-4">
                <UnavailableOffline
                    onRetry={reload}
                    message="Open this employee once while online to read their placements offline."
                />
            </div>
        );
    }
    if (status === 'error' || status === 'not-found') {
        return (
            <div className="p-4">
                <Alert
                    tone="danger"
                    title="Could not load placements"
                    action={
                        <Button size="sm" variant="secondary" onClick={reload}>
                            Retry
                        </Button>
                    }
                >
                    {error ? error.message : 'Something went wrong.'}
                </Alert>
            </div>
        );
    }

    return (
        <>
            {fromCache && (
                <div className="px-4 pt-4">
                    <StaleDataNotice fetchedAt={fetchedAt} />
                </div>
            )}
            {placements.length === 0 ? (
                <div className="flex items-center gap-3 px-4 py-4 text-sm text-ink-muted">
                    <Briefcase aria-hidden="true" className="h-5 w-5 shrink-0" />
                    <p>Not placed with any client</p>
                </div>
            ) : (
                <ul className="divide-y divide-line">
                    {placements.map((p) => (
                        <EmployeePlacementRow key={p.id} placement={p} today={today} />
                    ))}
                </ul>
            )}
        </>
    );
}

/** One placement: the whole row links to /contracts/:contractId. Missing client or contract shows a fallback. */
function EmployeePlacementRow({ placement, today }) {
    const badge = placementBadge(placement, today);
    const ended = isEnded(placement, today);
    const contractLine = [placement.contractReference || 'Unknown contract', placement.role].filter(Boolean).join(' · ');
    const rateLine = [rateTypeLabel(placement.rateType), formatMoney(placement.rateAmount, placement.currency)]
        .filter(Boolean)
        .join(' · ');

    const body = (
        <>
            <div className="min-w-0 flex-1 space-y-0.5">
                <p
                    className={`truncate text-sm font-medium sm:text-base ${
                        ended || !placement.clientName ? 'text-ink-muted' : 'text-ink'
                    }`}
                >
                    {placement.clientName || 'Unknown client'}
                </p>
                <p className="truncate text-sm text-ink">{contractLine}</p>
                {rateLine && <p className="text-sm text-ink-muted tabular-nums">{rateLine}</p>}
                <p className="text-xs text-ink-muted tabular-nums">{contractDates(placement)}</p>
            </div>
            {badge && (
                <div className="shrink-0">
                    <StatusBadge label={badge.label} tone={badge.tone} />
                </div>
            )}
        </>
    );
    const classes = 'flex min-h-11 w-full items-start gap-3 px-4 py-3 text-left';

    if (!placement.contractId) return <li className={classes}>{body}</li>;
    return (
        <li>
            <Link
                to={`/contracts/${encodeURIComponent(placement.contractId)}`}
                className={`${classes} transition-colors hover:bg-canvas`}
            >
                {body}
                <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 self-center text-ink-muted" />
            </Link>
        </li>
    );
}
