import { CircleAlert, CircleCheck, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { statusLabel, weekdayShort } from '../../utils/attendance.js';
import Button from '../ui/Button.jsx';
import Sheet from '../ui/Sheet.jsx';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * The sheet's sync line: "All changes saved", "3 changes waiting to sync" (amber), or
 * "2 changes not saved · Review" (red), which opens the list of this sheet's failed days with Retry and Discard.
 *   failed: [{ key, placementId, date, status, error, itemId }], names: Map placementId -> employee name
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
                    {failed.map((f) => (
                        <li key={f.key} className="space-y-2 p-3">
                            <div>
                                <p className="text-sm font-medium text-ink">
                                    {names.get(f.placementId) || 'Unknown employee'} · {f.date} ({weekdayShort(f.date)})
                                </p>
                                <p className="text-sm text-ink-muted">{f.status ? statusLabel(f.status) : 'Clear the day'}</p>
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
