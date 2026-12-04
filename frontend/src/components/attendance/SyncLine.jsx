import { CircleAlert, CircleCheck, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { statusLabel, weekdayShort } from '../../utils/attendance.js';
import Button from '../ui/Button.jsx';
import Sheet from '../ui/Sheet.jsx';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Failed days as review rows: one row per single-day change, one row per "Mark remaining as Present" item. */
function reviewRows(failed, names) {
    const rows = [];
    const fills = new Map();
    for (const f of failed) {
        if (!f.batch) {
            rows.push({
                key: f.key,
                itemId: f.itemId,
                title: `${names.get(f.placementId) || 'Unknown employee'} · ${f.date} (${weekdayShort(f.date)})`,
                detail: f.status ? statusLabel(f.status) : 'Clear the day',
                error: f.error,
            });
            continue;
        }
        let row = fills.get(f.itemId);
        if (!row) {
            row = { key: f.itemId, itemId: f.itemId, error: f.error, people: new Set(), from: f.date, to: f.date, count: 0 };
            fills.set(f.itemId, row);
            rows.push(row);
        }
        row.count += 1;
        row.people.add(names.get(f.placementId) || 'Unknown employee');
        if (f.date < row.from) row.from = f.date;
        if (f.date > row.to) row.to = f.date;
    }
    for (const row of fills.values()) {
        const range = row.from === row.to ? row.from : `${row.from} to ${row.to}`;
        row.title = `Mark remaining as Present · ${plural(row.count, 'day', 'days')}`;
        row.detail = `${[...row.people].join(', ')} · ${range}. Retry and Discard apply to all of these days.`;
    }
    return rows;
}

/**
 * The sheet's sync line: "All changes saved", "3 changes waiting to sync" (amber), or
 * "2 changes not saved · Review" (red), which opens the list of this sheet's failed days with Retry and Discard.
 *   failed: [{ key, placementId, date, status, error, itemId, batch }], names: Map placementId -> employee name
 * The days of one failed "Mark remaining as Present" (F-29) item are listed as one row.
 */
export default function SyncLine({ pendingCount, failed, names, online, onRetry, onDiscard }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(null);

    const act = async (itemId, fn) => {
        setBusy(itemId);
        try {
            await fn(itemId);
        } finally {
            setBusy(null);
        }
    };

    let line;
    if (failed.length > 0) {
        line = (
            <span className="flex items-center gap-1.5 text-danger-700">
                <CircleAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
                {plural(failed.length, 'change', 'changes')} not saved ·
                <button type="button" onClick={() => setOpen(true)} className="font-semibold underline underline-offset-2">
                    Review
                </button>
                {pendingCount > 0 && <span className="text-warning-700">· {pendingCount} waiting</span>}
            </span>
        );
    } else if (pendingCount > 0) {
        line = (
            <span className="flex items-center gap-1.5 text-warning-700">
                <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0" />
                {plural(pendingCount, 'change', 'changes')} waiting to sync
                {!online && <span className="text-ink-muted">· sent when you are back online</span>}
            </span>
        );
    } else {
        line = (
            <span className="flex items-center gap-1.5 text-success-700">
                <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                All changes saved
            </span>
        );
    }

    return (
        <>
            <p role="status" className="text-sm">
                {line}
            </p>
            <Sheet open={open && failed.length > 0} onClose={() => setOpen(false)} title="Changes not saved">
                <ul className="divide-y divide-line rounded-lg border border-line">
                    {reviewRows(failed, names).map((f) => (
                        <li key={f.key} className="space-y-2 p-3">
                            <div>
                                <p className="text-sm font-medium text-ink">{f.title}</p>
                                <p className="text-sm text-ink-muted">{f.detail}</p>
                                <p className="mt-1 text-sm text-danger-700">Not saved: {f.error || 'Unknown error'}</p>
                            </div>
                            <div className="flex gap-2">
                                <Button size="sm" variant="secondary" loading={busy === f.itemId} onClick={() => act(f.itemId, onRetry)}>
                                    Retry
                                </Button>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-danger-700 hover:bg-danger-50"
                                    disabled={busy === f.itemId}
                                    onClick={() => act(f.itemId, onDiscard)}
                                >
                                    Discard
                                </Button>
                            </div>
                        </li>
                    ))}
                </ul>
            </Sheet>
        </>
    );
}
