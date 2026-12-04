import { History } from 'lucide-react';
import { formatDateTime } from '../../utils/format.js';

/** Shown under the header when a screen's data came from the service worker cache. */
export default function StaleDataNotice({ fetchedAt, className = '' }) {
    if (!fetchedAt) return null;
    return (
        <p
            role="status"
            className={`flex items-center gap-2 rounded-md border border-warning-500/30 bg-warning-50 px-3 py-2 text-sm text-warning-700 ${className}`}
        >
            <History aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>
                Last updated <span className="tabular-nums">{formatDateTime(fetchedAt, { seconds: false })}</span>
            </span>
        </p>
    );
}
