import { formatDateTime } from '../utils/format.js';

const STYLES = {
    checking: { dot: 'bg-ink-muted animate-pulse', ring: 'ring-line', label: 'Checking API…' },
    online: { dot: 'bg-success-600', ring: 'ring-success-600/30', label: 'API online' },
    unreachable: { dot: 'bg-danger-600', ring: 'ring-danger-600/30', label: 'API unreachable' },
    offline: { dot: 'bg-ink-muted', ring: 'ring-line', label: 'Offline' },
};

export default function HealthIndicator({ status, serverTimestamp, onRetry }) {
    const s = STYLES[status] || STYLES.checking;
    return (
        <div
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-3 rounded-full bg-surface px-4 py-2 text-sm shadow-sm ring-1 ${s.ring}`}
        >
            <span className="relative flex h-2.5 w-2.5">
                {status === 'online' && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-600 opacity-50" />
                )}
                <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${s.dot}`} />
            </span>
            <span className="font-medium text-ink">{s.label}</span>
            {status === 'online' && serverTimestamp && (
                <span className="text-ink-muted tabular-nums">· {formatDateTime(serverTimestamp)}</span>
            )}
            {status === 'unreachable' && onRetry && (
                <button type="button" onClick={onRetry} className="font-medium text-danger-700 underline-offset-2 hover:underline">
                    Retry
                </button>
            )}
        </div>
    );
}
