import { useEffect, useMemo, useState } from 'react';
import { defaultFillUpTo, employeeLabel, remainingWorkingCells } from '../../utils/attendance.js';
import DateField from '../form/DateField.jsx';
import SelectField from '../form/SelectField.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Sheet from '../ui/Sheet.jsx';

const ALL = 'all';
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * "Mark remaining as Present" (F-29): a scope (all employees on the sheet, or one placement) and "Up to"
 * (default today in the current month, else the month's last day), a preview of what will be filled, then Apply.
 * The days come from remainingWorkingCells() on the merged view, so changes waiting to sync count as a status.
 *   initialScope  'all' or a placementId (from the grid row menu)
 *   onApply([{ placementId, date }]) -> Promise; the sheet closes when it resolves
 */
export default function BulkPresentSheet({ open, initialScope, month, placements, days, cells, today, online, onApply, onClose }) {
    const [scope, setScope] = useState(ALL);
    const [upTo, setUpTo] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!open) return;
        setScope(initialScope && placements.some((p) => p.placementId === initialScope) ? initialScope : ALL);
        setUpTo(defaultFillUpTo(days, today));
        setBusy(false);
        // Reset only when the sheet opens, not on every sync of the merged view.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, initialScope]);

    const validUpTo = days.includes(upTo);
    const scoped = useMemo(
        () => (scope === ALL ? placements : placements.filter((p) => p.placementId === scope)),
        [scope, placements]
    );
    const fill = useMemo(
        () => (open && validUpTo ? remainingWorkingCells({ placements: scoped, days, cells, upTo }) : []),
        [open, validUpTo, scoped, days, cells, upTo]
    );
    const perPlacement = useMemo(() => {
        const counts = new Map();
        for (const c of fill) counts.set(c.placementId, (counts.get(c.placementId) || 0) + 1);
        return scoped.filter((p) => counts.has(p.placementId)).map((p) => ({ placement: p, count: counts.get(p.placementId) }));
    }, [fill, scoped]);
    const futureDays = fill.filter((c) => c.date > today).length;

    if (!open) return null;

    const apply = async () => {
        if (busy || fill.length === 0) return;
        setBusy(true);
        try {
            await onApply(fill);
        } finally {
            setBusy(false);
        }
    };

    const options = [
        { value: ALL, label: `All employees (${placements.length})` },
        ...placements.map((p) => ({ value: p.placementId, label: employeeLabel(p) })),
    ];

    return (
        <Sheet
            open={open}
            onClose={busy ? undefined : onClose}
            title="Mark remaining as Present"
            footer={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={busy}>
                        Cancel
                    </Button>
                    <Button onClick={apply} loading={busy} disabled={fill.length === 0}>
                        {fill.length > 0 ? `Fill ${plural(fill.length, 'day', 'days')}` : 'Fill'}
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <SelectField label="Employees" value={scope} onChange={(value) => setScope(value || ALL)} options={options} />
                <DateField
                    label="Up to"
                    value={upTo}
                    onChange={(value) => setUpTo(value)}
                    min={days[0]}
                    max={days[days.length - 1]}
                    error={validUpTo ? null : `Choose a day in ${month}.`}
                    hint="This day is included."
                />

                <div role="status" className="rounded-lg border border-line bg-canvas p-3">
                    {!validUpTo ? (
                        <p className="text-sm text-ink-muted">Choose the last day to fill.</p>
                    ) : fill.length === 0 ? (
                        <p className="text-sm text-ink">Nothing to fill: every working day up to {upTo} already has a status.</p>
                    ) : (
                        <>
                            <p className="text-sm font-semibold text-ink">
                                Fill {plural(fill.length, 'day', 'days')} as Present up to {upTo}?
                            </p>
                            <ul className="mt-2 space-y-1">
                                {perPlacement.map(({ placement, count }) => (
                                    <li key={placement.placementId} className="flex gap-2 text-sm">
                                        <span className="min-w-0 flex-1 truncate text-ink">{employeeLabel(placement)}</span>
                                        <span className="shrink-0 text-ink-muted tabular-nums">{plural(count, 'day', 'days')}</span>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>

                <p className="text-sm text-ink-muted">
                    Only Unmarked working days inside each placement's dates are filled. Days that already have a status
                    (including changes waiting to sync), the contract's weekly off days and Holidays stay as they are.
                </p>
                {futureDays > 0 && (
                    <Alert tone="warning" title={`${plural(futureDays, 'day is', 'days are')} after today (${today})`}>
                        They are marked Present in advance. You can change any day later.
                    </Alert>
                )}
                {!online && (
                    <Alert tone="info" title="You are offline">
                        The days are saved on this device and sent when you are back online.
                    </Alert>
                )}
            </div>
        </Sheet>
    );
}
