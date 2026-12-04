import { FileText, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { listClientContracts } from '../../api/contracts.js';
import useResource from '../../hooks/useResource.js';
import StaleDataNotice from '../offline/StaleDataNotice.jsx';
import UnavailableOffline from '../state/UnavailableOffline.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ListItem from '../ui/ListItem.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import {
    CONTRACT_STATUS,
    activeFirst,
    contractMeta,
    contractPath,
    contractStatusBadge,
    sortedContracts,
} from './contractList.js';

/**
 * Contracts section on client details (F-22), registered in CLIENT_DETAIL_SECTIONS (src/sections.js, P-06).
 * Gets `{ client }` from the page. Loads the client's contracts (every status), shows active ones first and then
 * ended ones, each newest start first, with a status badge and a link to the contract details.
 * "New contract" opens /contracts/new?clientId=<id>; it is disabled for an archived client. Handles its own
 * loading, stale (cached), unavailable-offline and error states inside the card.
 */
export default function ClientContractsSection({ client }) {
    const clientId = client && client.id;
    const resource = useResource(({ signal }) => listClientContracts(clientId, { signal }), [clientId], {
        enabled: Boolean(clientId),
    });
    const contracts = useMemo(() => activeFirst(sortedContracts(resource.data)), [resource.data]);
    const archived = client && client.status === 'ARCHIVED';

    const action = (
        <Button
            size="sm"
            variant="secondary"
            icon={Plus}
            to={clientId ? `/contracts/new?clientId=${encodeURIComponent(clientId)}` : undefined}
            disabled={archived || !clientId}
            title={archived ? "Archived clients can't get new contracts" : undefined}
        >
            New contract
        </Button>
    );

    return (
        <Card title="Contracts" actions={action} padded={false}>
            <SectionBody resource={resource} contracts={contracts} archived={archived} />
        </Card>
    );
}

function SectionBody({ resource, contracts, archived }) {
    const { status, fromCache, fetchedAt, error, reload } = resource;

    if (status === 'loading') {
        return (
            <div className="p-4">
                <Skeleton lines={3} />
            </div>
        );
    }
    if (status === 'unavailable') {
        return (
            <div className="p-4">
                <UnavailableOffline
                    onRetry={reload}
                    message="Open this client once while online to read its contracts offline."
                />
            </div>
        );
    }
    if (status === 'error' || status === 'not-found') {
        return (
            <div className="p-4">
                <Alert
                    tone="danger"
                    title="Could not load contracts"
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
    }

    return (
        <>
            {fromCache && (
                <div className="px-4 pt-4">
                    <StaleDataNotice fetchedAt={fetchedAt} />
                </div>
            )}
            {contracts.length === 0 ? (
                <div className="flex items-center gap-3 px-4 py-4 text-sm text-ink-muted">
                    <FileText aria-hidden="true" className="h-5 w-5 shrink-0" />
                    <p>
                        No contracts yet
                        {archived ? '. Restore this client to add one.' : ''}
                    </p>
                </div>
            ) : (
                <ul className="divide-y divide-line">
                    {contracts.map((c) => {
                        const badge = contractStatusBadge(c);
                        return (
                            <ListItem
                                key={c.id}
                                title={c.reference}
                                subtitle={contractMeta(c)}
                                muted={c.status === CONTRACT_STATUS.ENDED}
                                to={contractPath(c)}
                                trailing={<StatusBadge label={badge.label} tone={badge.tone} />}
                            />
                        );
                    })}
                </ul>
            )}
        </>
    );
}
