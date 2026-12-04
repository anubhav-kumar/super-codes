import { FileText, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listContracts } from '../api/contracts.js';
import ClientSelect from '../components/clients/ClientSelect.jsx';
import {
    CONTRACT_STATUS,
    contractMeta,
    contractPath,
    sortedContracts,
} from '../components/contracts/contractList.js';
import SegmentedControl from '../components/form/SegmentedControl.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ListItem from '../components/ui/ListItem.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import useResource from '../hooks/useResource.js';

const FILTERS = [
    { value: 'active', label: 'Active' },
    { value: 'ended', label: 'Ended' },
    { value: 'all', label: 'All' },
];
const FILTER_STATUS = { active: CONTRACT_STATUS.ACTIVE, ended: CONTRACT_STATUS.ENDED, all: null };

/**
 * Contracts (F-22, /contracts). Loads every contract once (all statuses, with the current placement count) and
 * filters on the device: status in ?status= (active by default, ended, all) and client in ?clientId=.
 * Rows link to the contract details (/contracts/:contractId). Read offline: the cached list and all its filters
 * work offline with the stale-data notice.
 */
export default function ContractsPage() {
    const [params, setParams] = useSearchParams();
    const filter = FILTERS.some((f) => f.value === params.get('status')) ? params.get('status') : 'active';
    const clientId = params.get('clientId') || '';

    const resource = useResource(({ signal }) => listContracts({ signal }), []);
    const contracts = useMemo(() => sortedContracts(resource.data), [resource.data]);

    const setParam = (key, value, fallback = '') => {
        setParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                if (value && value !== fallback) next.set(key, value);
                else next.delete(key);
                return next;
            },
            { replace: true }
        );
    };
    const setFilter = (value) => setParam('status', value, 'active');
    const setClient = (value) => setParam('clientId', value);

    const status = FILTER_STATUS[filter];
    const forClient = clientId ? contracts.filter((c) => c.clientId === clientId) : contracts;
    const shown = status ? forClient.filter((c) => c.status === status) : forClient;

    const newButton = (
        <Button icon={Plus} to="/contracts/new">
            New contract
        </Button>
    );

    return (
        <>
            <PageHeader
                title="Contracts"
                actions={
                    <Button icon={Plus} to="/contracts/new" aria-label="New contract">
                        <span className="hidden sm:inline">New contract</span>
                    </Button>
                }
            />
            <PageContent>
                <ResourceView resource={resource}>
                    {() => {
                        if (contracts.length === 0) {
                            return (
                                <EmptyState
                                    icon={FileText}
                                    title="No contracts yet"
                                    message="Create a contract with a client to place employees on it."
                                    action={newButton}
                                />
                            );
                        }
                        return (
                            <>
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                                    <div className="sm:flex-1">
                                        <ClientSelect
                                            status="all"
                                            allowAll
                                            label="Client"
                                            labelHidden
                                            value={clientId}
                                            onChange={(value) => setClient(value)}
                                        />
                                    </div>
                                    <SegmentedControl
                                        label="Contract status"
                                        options={FILTERS}
                                        value={filter}
                                        onChange={setFilter}
                                        className="w-full sm:w-auto"
                                    />
                                </div>

                                {shown.length > 0 && (
                                    <p className="text-sm text-ink-muted" aria-live="polite">
                                        {shown.length === 1 ? '1 contract' : `${shown.length} contracts`}
                                    </p>
                                )}

                                {shown.length === 0 ? (
                                    <NoMatch
                                        filter={filter}
                                        clientFiltered={Boolean(clientId)}
                                        clientHasContracts={forClient.length > 0}
                                        onShowAllClients={() => setClient('')}
                                        onShowAllStatuses={() => setFilter('all')}
                                    />
                                ) : (
                                    <Card padded={false}>
                                        <ul className="divide-y divide-line">
                                            {shown.map((c) => {
                                                const ended = c.status === CONTRACT_STATUS.ENDED;
                                                return (
                                                    <ListItem
                                                        key={c.id}
                                                        title={c.reference}
                                                        subtitle={c.clientName}
                                                        meta={contractMeta(c)}
                                                        muted={ended}
                                                        to={contractPath(c)}
                                                        trailing={ended ? <StatusBadge label="Ended" /> : null}
                                                    />
                                                );
                                            })}
                                        </ul>
                                    </Card>
                                )}
                            </>
                        );
                    }}
                </ResourceView>
            </PageContent>
        </>
    );
}

/** Empty state when contracts exist but none match the filters. */
function NoMatch({ filter, clientFiltered, clientHasContracts, onShowAllClients, onShowAllStatuses }) {
    if (clientFiltered && !clientHasContracts) {
        return (
            <EmptyState
                icon={FileText}
                title="No contracts for this client"
                action={
                    <Button variant="secondary" onClick={onShowAllClients}>
                        Show all clients
                    </Button>
                }
            />
        );
    }
    const ended = filter === 'ended';
    return (
        <EmptyState
            icon={FileText}
            title={ended ? 'No ended contracts' : 'No active contracts'}
            message={ended ? 'Contracts you end show here.' : undefined}
            action={
                <Button variant="secondary" onClick={onShowAllStatuses}>
                    Show all contracts
                </Button>
            }
        />
    );
}
