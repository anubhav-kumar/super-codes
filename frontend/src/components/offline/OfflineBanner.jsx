import { WifiOff } from 'lucide-react';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';

/** App-level, non-blocking offline message. Rendered once in App.jsx. */
export default function OfflineBanner() {
    const { online } = useOnlineStatus();
    if (online) return null;
    return (
        <div
            role="status"
            className="flex items-center justify-center gap-2 bg-warning-500 px-4 py-2 text-center text-sm font-medium text-ink"
        >
            <WifiOff aria-hidden="true" className="h-4 w-4 shrink-0" />
            You are offline. Showing saved data.
        </div>
    );
}
