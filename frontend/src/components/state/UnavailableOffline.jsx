import { WifiOff } from 'lucide-react';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';

/** Shown when the device is offline and the screen was never loaded online. */
export default function UnavailableOffline({
    onRetry,
    message = 'Open this screen once while online to read it offline.',
}) {
    return (
        <EmptyState
            icon={WifiOff}
            title="Not available offline"
            message={message}
            action={
                onRetry && (
                    <Button variant="secondary" onClick={onRetry}>
                        Retry
                    </Button>
                )
            }
        />
    );
}
