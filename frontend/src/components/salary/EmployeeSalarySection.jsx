import { Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { listSalaries } from '../../api/salaries.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import useResource from '../../hooks/useResource.js';
import { formatDate, todayIso } from '../../utils/format.js';
import StaleDataNotice from '../offline/StaleDataNotice.jsx';
import UnavailableOffline from '../state/UnavailableOffline.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ListItem from '../ui/ListItem.jsx';
import Money from '../ui/Money.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import { salaryTimeline } from './salaryTimeline.js';
import { confirmSavedSalaries, mergeSavedSalaries } from './savedSalaries.js';

/** Path of the Add salary screen (F-18). */
export const salaryNewPath = (employeeId) => `/employees/${encodeURIComponent(employeeId)}/salaries/new`;

/** Path of the Edit salary screen (F-20). */
export const salaryEditPath = (employeeId, salaryId) =>
    `/employees/${encodeURIComponent(employeeId)}/salaries/${encodeURIComponent(salaryId)}/edit`;

// A change made on this device that the list does not show yet (eventually consistent index): reload up to this many times.
const CONFIRM_RETRIES = 3;
const CONFIRM_DELAY_MS = 1500;

/** "Add salary" (online only). `defaultCurrency` preselects the currency on the add screen. */
export function AddSalaryButton({ employeeId, defaultCurrency }) {
    const { online } = useOnlineStatus();
    if (!online) {
        return (
            <Button size="sm" variant="secondary" icon={Plus} disabled>
                Add salary
            </Button>
        );
    }
    return (
        <Button
            size="sm"
            variant="secondary"
            icon={Plus}
            to={salaryNewPath(employeeId)}
            state={{ fromDetails: true, defaultCurrency: defaultCurrency || undefined }}
        >
            Add salary
        </Button>
    );
}

/**
 * One salary entry row: "SGD 6,500.00 / month", "From 2026-04-01", the note (in full, wrapped).
 * With `to` the row is a link; `state` is passed as the router location state on a plain click.
 */
export function SalaryRow({ salary, trailing, to, state }) {
    const navigate = useNavigate();
    const onClick =
        to && state
            ? (event) => {
                  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  navigate(to, { state });
              }
            : undefined;
    return (
        <ListItem
            title={
                <>
                    <Money amount={salary.amount} currency={salary.currency} /> <span className="text-ink-muted">/ month</span>
                </>
            }
            subtitle={<span className="tabular-nums">From {formatDate(salary.effectiveFrom)}</span>}
            meta={salary.note ? <span className="whitespace-normal break-words">{salary.note}</span> : undefined}
            trailing={trailing}
            to={to}
            onClick={onClick}
        />
    );
}

function CurrentSalary({ current, entries }) {
    if (!current) {
        // Every entry starts after today: the oldest one is the first to apply.
        const first = entries[entries.length - 1];
        return (
            <div className="p-4">
                <p className="text-sm text-ink-muted">Current salary</p>
                <p className="mt-1 text-base font-semibold text-ink">No current salary</p>
                <p className="mt-0.5 text-sm text-ink-muted">
                    The first salary starts on <span className="tabular-nums">{formatDate(first.effectiveFrom)}</span>.
                </p>
            </div>
        );
    }
    return (
        <div className="p-4">
            <p className="text-sm text-ink-muted">Current salary</p>
            <p className="mt-1 text-2xl font-semibold text-ink">
                <Money amount={current.amount} currency={current.currency} />{' '}
                <span className="text-base font-normal text-ink-muted">/ month</span>
            </p>
            <p className="mt-0.5 text-sm text-ink-muted">
                Since <span className="tabular-nums">{formatDate(current.effectiveFrom)}</span>
            </p>
        </div>
    );
}

function SalaryHistory({ employeeId, entries, current, upcoming }) {
    return (
        <>
            <h3 className="border-t border-line px-4 pt-3 pb-1 text-sm font-semibold text-ink-muted">History</h3>
            <ul className="divide-y divide-line" aria-label="Salary history">
                {entries.map((salary) => {
                    let trailing;
                    if (current && salary.id === current.id) trailing = <StatusBadge label="Current" tone="success" />;
                    else if (upcoming.has(salary.id)) trailing = <StatusBadge label="Upcoming" tone="primary" />;
                    return (
                        <SalaryRow
                            key={salary.id}
                            salary={salary}
                            trailing={trailing}
                            to={salaryEditPath(employeeId, salary.id)}
                            state={{ fromDetails: true }}
                        />
                    );
                })}
            </ul>
        </>
    );
}

/**
 * Salary section on employee details (F-19; registered in src/sections.js under P-05; gets { employee }).
 * Loads every entry with GET /salaries?employeeId= and shows the current salary (latest effective-from on or
 * before the device's today) and the full history, newest effective date first, with "Current" and "Upcoming"
 * badges. Its four states are shown inside the card. Read offline: an employee opened before is served from the
 * service worker cache with StaleDataNotice. "Add salary" (F-18) is online only and preselects the currency of
 * the newest entry. Each history row opens Edit salary (F-20; Save and Delete are online only there).
 * Coming back from the add or edit screen remounts the section, so the list loads again. The list can lag about a
 * second behind a write, so this device's changes (savedSalaries.js) are applied on top of it: a just-added or
 * just-edited entry shows with its saved values, a just-deleted one is hidden, and the list is reloaded until a
 * fresh copy agrees.
 */
export default function EmployeeSalarySection({ employee }) {
    const employeeId = employee.id;
    const { online } = useOnlineStatus();
    const resource = useResource(({ signal }) => listSalaries(employeeId, { signal }), [employeeId]);
    const { status, data, fromCache, fetchedAt, refreshing, error, reload } = resource;
    const retriesRef = useRef(0);

    const serverItems = status === 'loaded' && data && Array.isArray(data.items) ? data.items : null;
    const fresh = Boolean(serverItems) && !fromCache;

    // Forget the changes a fresh list agrees with; reload a few times while some are not listed yet.
    useEffect(() => {
        if (!fresh || refreshing) return undefined;
        const pending = confirmSavedSalaries(employeeId, serverItems);
        if (!pending || retriesRef.current >= CONFIRM_RETRIES) return undefined;
        retriesRef.current += 1;
        const timer = setTimeout(reload, CONFIRM_DELAY_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fresh, refreshing, data, employeeId, reload]);

    let timeline = null;
    if (serverItems) timeline = salaryTimeline(mergeSavedSalaries(employeeId, serverItems), todayIso());
    const latest = timeline && timeline.entries[0];

    let body;
    if (status === 'loading') {
        body = (
            <div className="p-4">
                <Skeleton lines={3} />
            </div>
        );
    } else if (status === 'unavailable') {
        body = (
            <div className="p-4">
                <UnavailableOffline onRetry={reload} message="Open this employee once while online to read the salary offline." />
            </div>
        );
    } else if (!timeline) {
        body = (
            <div className="p-4">
                <Alert
                    tone="danger"
                    title="Could not load the salary"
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
    } else if (timeline.entries.length === 0) {
        body = (
            <div className="p-4">
                <p className="text-base font-semibold text-ink">No salary recorded</p>
                <p className="mt-0.5 text-sm text-ink-muted">Record the monthly gross salary and each revision with the date it starts.</p>
            </div>
        );
    } else {
        body = (
            <>
                <CurrentSalary current={timeline.current} entries={timeline.entries} />
                <SalaryHistory employeeId={employeeId} entries={timeline.entries} current={timeline.current} upcoming={timeline.upcoming} />
            </>
        );
    }

    return (
        <Card
            title="Salary"
            padded={false}
            actions={<AddSalaryButton employeeId={employeeId} defaultCurrency={latest ? latest.currency : undefined} />}
        >
            {timeline && fromCache && <StaleDataNotice fetchedAt={fetchedAt} className="mx-4 mt-4" />}
            {body}
            {!online && <p className="px-4 pb-3 text-xs text-ink-muted">Connect to the internet to add, edit or delete a salary.</p>}
        </Card>
    );
}
