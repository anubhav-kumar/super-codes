import { CircleAlert, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import useOutbox from '../../hooks/useOutbox.js';
import { formatDateTime } from '../../utils/format.js';
import Button from '../ui/Button.jsx';
import Sheet from '../ui/Sheet.jsx';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** A readable line for an outbox item. Features set `meta.label`; attendance items are described from their cells. */
export function describeOutboxItem(item) {
    const meta = item.meta || {};
    if (meta.label) return meta.label;
    if (meta.kind === 'attendance') {
        const count = Array.isArray(meta.cells) ? meta.cells.length : 0;
        return `Attendance ${meta.month || ''} · ${plural(count, 'change', 'changes')}`.replace(/\s+·/, ' ·');
    }
    return `${item.method} ${item.path}`;
}

/**
 * Header chip: "3 waiting to sync" (amber) or "2 not saved" (red). Hidden when the outbox is empty.
 * Tapping it opens a sheet listing the failed items with Retry and Discard.
 */
export default function SyncStatus() {
    const { items, pendingCount, failedCount, retry, discard } = useOutbox();
    const { online } = useOnlineStatus();
    const [open, setOpen] = useState(false);
    const [busyId, setBusyId] = useState(null);

    if (pendingCount === 0 && failedCount === 0 && !open) return null;

    const failed = items.filter((i) => i.status === 'failed');
    const chip =
        failedCount > 0
            ? { text: `${failedCount} not saved`, cls: 'bg-danger-50 text-danger-700 ring-danger-600/20', Icon: CircleAlert }
            : { text: `${pendingCount} waiting to sync`, cls: 'bg-warning-50 text-warning-700 ring-warning-500/30', Icon: RefreshCw };

    const act = async (id, fn) => {
        setBusyId(id);
        try {
            await fn(id);
        } finally {
            setBusyId(null);
        }
    };

    return (
        <>
            {(pendingCount > 0 || failedCount > 0) && (
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold whitespace-nowrap ring-1 ring-inset ${chip.cls}`}
                >
                    <chip.Icon aria-hidden="true" className="h-3.5 w-3.5" />
                    {chip.text}
                </button>
            )}
            <Sheet open={open} onClose={() => setOpen(false)} title="Changes on this device">
                <div className="space-y-4">
                    {pendingCount > 0 && (
                        <p className="text-sm text-ink-muted">
                            {plural(pendingCount, 'change is', 'changes are')} waiting to sync.{' '}
                            {online ? 'They are sent automatically.' : 'They are sent when you are back online.'}
                        </p>
                    )}
                    {failed.length === 0 ? (
                        <p className="text-sm text-ink-muted">No failed changes.</p>
                    ) : (
                        <ul className="divide-y divide-line rounded-lg border border-line">
                            {failed.map((item) => (
                                <li key={item.id} className="space-y-2 p-3">
                                    <div>
                                        <p className="text-sm font-medium text-ink">{describeOutboxItem(item)}</p>
                                        <p className="text-xs text-ink-muted tabular-nums">
                                            {formatDateTime(item.createdAt, { seconds: false })}
                                        </p>
                                        <p className="mt-1 text-sm text-danger-700">Not saved: {item.error || 'Unknown error'}</p>
                                    </div>
                                    <div className="flex gap-2">
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            loading={busyId === item.id}
                                            onClick={() => act(item.id, retry)}
                                        >
                                            Retry
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="text-danger-700 hover:bg-danger-50"
                                            disabled={busyId === item.id}
                                            onClick={() => act(item.id, discard)}
                                        >
                                            Discard
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </Sheet>
        </>
    );
}
