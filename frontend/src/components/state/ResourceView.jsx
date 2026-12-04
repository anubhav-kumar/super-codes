import { SearchX } from 'lucide-react';
import StaleDataNotice from '../offline/StaleDataNotice.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import UnavailableOffline from './UnavailableOffline.jsx';

/**
 * Renders the four screen states of a useResource() result:
 *   loading     -> `skeleton` (default: list skeleton)
 *   loaded      -> children(data), with StaleDataNotice above when the data came from the cache
 *   unavailable -> UnavailableOffline with Retry (`unavailableMessage` overrides its text)
 *   not-found   -> EmptyState with `notFoundTitle` and `notFoundAction` (e.g. a link back to the list)
 *   error       -> Alert with the server message and Retry
 */
export default function ResourceView({
    resource,
    skeleton,
    notFoundTitle = 'Not found',
    notFoundMessage,
    notFoundAction,
    unavailableMessage,
    children,
}) {
    const { status, data, fromCache, fetchedAt, error, reload } = resource;

    if (status === 'loading') return skeleton || <Skeleton variant="list" />;
    if (status === 'unavailable') return <UnavailableOffline onRetry={reload} message={unavailableMessage} />;
    if (status === 'not-found') {
        return <EmptyState icon={SearchX} title={notFoundTitle} message={notFoundMessage} action={notFoundAction} />;
    }
    if (status === 'error') {
        return (
            <Alert
                tone="danger"
                title="Could not load this screen"
                action={
                    <Button size="sm" variant="secondary" onClick={reload}>
                        Retry
                    </Button>
                }
            >
                {error ? error.message : 'Something went wrong.'}
            </Alert>
        );
    }
    return (
        <>
            {fromCache && <StaleDataNotice fetchedAt={fetchedAt} className="mb-4" />}
            {children(data)}
        </>
    );
}
