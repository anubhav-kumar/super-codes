import { UserPlus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { listTeamMembers } from '../api/team.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import TeamMemberSheet, { STATUS_BADGES } from '../components/team/TeamMemberSheet.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ListItem from '../components/ui/ListItem.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import useResource from '../hooks/useResource.js';
import useSession from '../hooks/useSession.js';

const sameId = (a, b) => Boolean(a && b) && String(a).toLowerCase() === String(b).toLowerCase();

/** Same order as the server: full name case-insensitively, then email. */
function byName(a, b) {
    const name = (a.fullName || '').localeCompare(b.fullName || '', undefined, { sensitivity: 'base' });
    return name || (a.email || '').localeCompare(b.email || '', undefined, { sensitivity: 'base' });
}

/** The newer of two copies of a User: what the last action returned, or the list once it has caught up. */
const newer = (listed, changed) => (changed && (!listed || changed.updatedAt >= listed.updatedAt) ? changed : listed);

/**
 * Team members (F-04, /team): every account with name, email and status, sorted by name.
 * Tapping a row opens TeamMemberSheet (set new password, deactivate or reactivate). Online only:
 * offline the cached list stays readable and the sheet's actions are disabled.
 */
export default function TeamPage() {
    const { user } = useSession();
    const resource = useResource(({ signal }) => listTeamMembers({ signal }), []);

    // Users returned by actions in this visit, shown until a reload brings the same or newer data.
    const [changed, setChanged] = useState({});
    const [selectedId, setSelectedId] = useState(null);

    const members = useMemo(() => {
        const items = (resource.data && resource.data.items) || [];
        return items.map((m) => newer(m, changed[m.id])).sort(byName);
    }, [resource.data, changed]);

    const selected = selectedId ? members.find((m) => m.id === selectedId) || null : null;

    const handleUpdated = (updated) => {
        setChanged((c) => ({ ...c, [updated.id]: updated }));
        resource.reload();
    };

    return (
        <>
            <PageHeader
                title="Team"
                actions={
                    <Button icon={UserPlus} to="/team/new" aria-label="Add team member">
                        <span className="hidden sm:inline">Add team member</span>
                    </Button>
                }
            />
            <PageContent>
                <ResourceView resource={resource}>
                    {() =>
                        members.length === 0 ? (
                            <EmptyState
                                icon={Users}
                                title="No team members yet"
                                message="Add the people who work on invoicing with you."
                                action={
                                    <Button icon={UserPlus} to="/team/new">
                                        Add team member
                                    </Button>
                                }
                            />
                        ) : (
                            <Card padded={false}>
                                <ul className="divide-y divide-line">
                                    {members.map((m) => {
                                        const isSelf = sameId(m.id, user && user.id);
                                        const badge = STATUS_BADGES[m.status] || { label: m.status, tone: 'neutral' };
                                        return (
                                            <ListItem
                                                key={m.id}
                                                title={m.fullName}
                                                subtitle={m.email}
                                                muted={m.status === 'DEACTIVATED'}
                                                onClick={() => setSelectedId(m.id)}
                                                trailing={
                                                    <span className="flex flex-wrap items-center justify-end gap-1.5">
                                                        {isSelf && <StatusBadge label="You" tone="primary" />}
                                                        <StatusBadge label={badge.label} tone={badge.tone} />
                                                    </span>
                                                }
                                            />
                                        );
                                    })}
                                </ul>
                            </Card>
                        )
                    }
                </ResourceView>
            </PageContent>

            {selected && (
                <TeamMemberSheet
                    key={selected.id}
                    member={selected}
                    isSelf={sameId(selected.id, user && user.id)}
                    onClose={() => setSelectedId(null)}
                    onUpdated={handleUpdated}
                />
            )}
        </>
    );
}
