import { Building2, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { listClients } from '../api/clients.js';
import { CLIENT_STATUS, clientSubtitle, sortedClients } from '../components/clients/clientList.js';
import SearchField from '../components/form/SearchField.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ListItem from '../components/ui/ListItem.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import useOutbox from '../hooks/useOutbox.js';
import useResource from '../hooks/useResource.js';
import { getRecentClientId, waitingByClient } from '../utils/attendance.js';
import { currentMonth } from '../utils/format.js';

const normalize = (text) => (text || '').trim().toLocaleLowerCase();

function WaitingBadge({ counts }) {
    if (!counts) return null;
    if (counts.failed > 0) return <StatusBadge tone="danger" label={`${counts.failed} not saved`} />;
    if (counts.pending > 0) return <StatusBadge tone="warning" label={`${counts.pending} waiting`} />;
    return null;
}

/**
 * Attendance: choose a client (F-28, /attendance). Active clients with search; tapping one opens its sheet for the
 * current month. The client opened last is pinned on top as "Recent". A client with unsynced changes shows an
 * amber "2 waiting" badge (red "1 not saved" when a change failed). Offline: the cached client list.
 */
export default function AttendancePage() {
    const [query, setQuery] = useState('');
    const resource = useResource(({ signal }) => listClients({ signal }), []);
    const clients = useMemo(() => sortedClients(resource.data), [resource.data]);
    const { items } = useOutbox();
    const waiting = useMemo(() => waitingByClient(items), [items]);
    const recentId = useMemo(() => getRecentClientId(), []);
    const month = currentMonth();

    const sheetPath = (c) => `/attendance/${encodeURIComponent(c.id)}/${month}`;
    const row = (c) => (
        <ListItem
            key={c.id}
            title={c.companyName}
            subtitle={clientSubtitle(c)}
            to={sheetPath(c)}
            trailing={<WaitingBadge counts={waiting.get(c.id)} />}
        />
    );

    return (
        <>
            <PageHeader title="Attendance" />
            <PageContent>
                <ResourceView resource={resource}>
                    {() => {
                        const active = clients.filter((c) => c.status === CLIENT_STATUS.ACTIVE);
                        if (active.length === 0) {
                            return (
                                <EmptyState
                                    icon={Building2}
                                    title="No active clients"
                                    message="Add a client and place employees on a contract to mark attendance."
                                    action={<Button to="/clients/new">Add client</Button>}
                                />
                            );
                        }
                        const needle = normalize(query);
                        const recent = !needle ? clients.find((c) => c.id === recentId) : null;
                        const shown = active.filter(
                            (c) => (!needle || normalize(c.companyName).includes(needle)) && (!recent || c.id !== recent.id)
                        );
                        return (
                            <>
                                <SearchField value={query} onChange={setQuery} placeholder="Search by company name" />
                                {recent && (
                                    <Card title="Recent" padded={false}>
                                        <ul className="divide-y divide-line">{row(recent)}</ul>
                                    </Card>
                                )}
                                {shown.length === 0 && needle ? (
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
                                    shown.length > 0 && (
                                        <Card title={recent ? 'All clients' : undefined} padded={false}>
                                            <ul className="divide-y divide-line">{shown.map(row)}</ul>
                                        </Card>
                                    )
                                )}
                            </>
                        );
                    }}
                </ResourceView>
            </PageContent>
        </>
    );
}
