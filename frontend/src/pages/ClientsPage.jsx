import { Building2, Plus, SearchX } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listClients } from '../api/clients.js';
import { CLIENT_STATUS, clientSubtitle, sortedClients } from '../components/clients/clientList.js';
import SearchField from '../components/form/SearchField.jsx';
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
    { value: 'archived', label: 'Archived' },
    { value: 'all', label: 'All' },
];
const FILTER_STATUS = { active: CLIENT_STATUS.ACTIVE, archived: CLIENT_STATUS.ARCHIVED, all: null };

const normalize = (text) => (text || '').trim().toLocaleLowerCase();

/**
 * Clients (F-14, /clients). Loads every client once (all statuses) and filters on the device:
 * status in ?status= (active by default, archived, all) and search by company name in ?q=.
 * Read offline: the cached list, its filters and search work offline with the stale-data notice.
 */
export default function ClientsPage() {
    const [params, setParams] = useSearchParams();
    const filter = FILTERS.some((f) => f.value === params.get('status')) ? params.get('status') : 'active';
    const query = params.get('q') || '';

    const resource = useResource(({ signal }) => listClients({ signal }), []);
    const clients = useMemo(() => sortedClients(resource.data), [resource.data]);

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
    const setQuery = (value) => setParam('q', value);

    const status = FILTER_STATUS[filter];
    const needle = normalize(query);
    const inFilter = status ? clients.filter((c) => c.status === status) : clients;
    const shown = needle ? inFilter.filter((c) => normalize(c.companyName).includes(needle)) : inFilter;

    const addButton = (
        <Button icon={Plus} to="/clients/new">
            Add client
        </Button>
    );

    return (
        <>
            <PageHeader
                title="Clients"
                actions={
                    <Button icon={Plus} to="/clients/new" aria-label="Add client">
                        <span className="hidden sm:inline">Add client</span>
                    </Button>
                }
            />
            <PageContent>
                <ResourceView resource={resource}>
                    {() => {
                        if (clients.length === 0) {
                            return (
                                <EmptyState
                                    icon={Building2}
                                    title="No clients yet"
                                    message="Add your first client to create contracts and invoices."
                                    action={addButton}
                                />
                            );
                        }
                        return (
                            <>
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                                    <SearchField
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Search by company name"
                                        className="sm:flex-1"
                                    />
                                    <SegmentedControl
                                        label="Client status"
                                        options={FILTERS}
                                        value={filter}
                                        onChange={setFilter}
                                        className="w-full sm:w-auto"
                                    />
                                </div>

                                {shown.length > 0 && (
                                    <p className="text-sm text-ink-muted" aria-live="polite">
                                        {shown.length === 1 ? '1 client' : `${shown.length} clients`}
                                    </p>
                                )}

                                {shown.length === 0 ? (
                                    needle ? (
                                        <EmptyState
                                            icon={SearchX}
                                            title={`No clients match "${query.trim()}".`}
                                            action={
                                                <Button variant="secondary" onClick={() => setQuery('')}>
                                                    Clear search
                                                </Button>
                                            }
                                        />
                                    ) : (
                                        <EmptyState
                                            icon={Building2}
                                            title={filter === 'archived' ? 'No archived clients' : 'No active clients'}
                                            message={
                                                filter === 'archived'
                                                    ? 'Clients you archive show here.'
                                                    : 'Every client is archived. Restore one or add a new client.'
                                            }
                                            action={filter === 'archived' ? undefined : addButton}
                                        />
                                    )
                                ) : (
                                    <Card padded={false}>
                                        <ul className="divide-y divide-line">
                                            {shown.map((c) => {
                                                const archived = c.status === CLIENT_STATUS.ARCHIVED;
                                                return (
                                                    <ListItem
                                                        key={c.id}
                                                        title={c.companyName}
                                                        subtitle={clientSubtitle(c)}
                                                        muted={archived}
                                                        to={`/clients/${encodeURIComponent(c.id)}`}
                                                        trailing={archived ? <StatusBadge label="Archived" /> : null}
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
