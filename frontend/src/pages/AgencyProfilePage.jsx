import { Landmark, Pencil } from 'lucide-react';
import { useState } from 'react';
import { AGENCY_PROFILE_DEFAULTS, getAgencyProfile, saveAgencyProfile } from '../api/agency.js';
import AgencyLogoCard from '../components/agency/AgencyLogoCard.jsx';
import AgencyProfileForm from '../components/agency/AgencyProfileForm.jsx';
import AgencyProfileView from '../components/agency/AgencyProfileView.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import useMutation from '../hooks/useMutation.js';
import useOnlineStatus from '../hooks/useOnlineStatus.js';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';

const OFFLINE_HINT = 'Connect to the internet to edit.';

/** "No profile yet" is a normal state: the contract answers saved: false; a 404 is treated the same way. */
function loadProfile({ signal }) {
    return getAgencyProfile({ signal }).catch((err) => {
        if (err && err.status === 404) return { data: AGENCY_PROFILE_DEFAULTS, fromCache: false, fetchedAt: null };
        throw err;
    });
}

/** The newer of the loaded profile and the one the last save returned (until a reload catches up). */
function newer(loaded, saved) {
    if (!saved) return loaded;
    if (!loaded || !loaded.updatedAt || (saved.updatedAt && saved.updatedAt >= loaded.updatedAt)) return saved;
    return loaded;
}

/**
 * Agency profile (F-06, /settings/agency). View mode shows the saved profile in cards; edit mode is one
 * form with every field except the logo. Before the first save it shows "Set up your agency profile",
 * which opens the form with the defaults (INV-, 1, 30 days). Read offline: the cached profile shows with
 * the stale notice and Edit is disabled. The logo card (F-07) saves the logo on its own, right away.
 */
export default function AgencyProfilePage() {
    const toast = useToast();
    const { online } = useOnlineStatus();
    const resource = useResource(loadProfile, []);
    const save = useMutation(saveAgencyProfile);

    const [editing, setEditing] = useState(false);
    const [savedProfile, setSavedProfile] = useState(null);

    const profile = resource.status === 'loaded' ? newer(resource.data || AGENCY_PROFILE_DEFAULTS, savedProfile) : null;
    const hasProfile = Boolean(profile && profile.saved);

    const startEditing = () => {
        save.reset();
        setEditing(true);
    };

    const handleSaved = (updated) => {
        setSavedProfile(updated);
        setEditing(false);
        toast.show('Saved');
        resource.reload();
    };

    /** A logo upload, replace or remove returns the updated profile: show it at once, then reload. */
    const handleLogoChange = (updated) => {
        setSavedProfile(updated);
        resource.reload();
    };

    const editAction =
        hasProfile && !editing ? (
            <Button
                icon={Pencil}
                variant="secondary"
                onClick={startEditing}
                disabled={!online}
                title={online ? undefined : OFFLINE_HINT}
                aria-label="Edit agency profile"
            >
                <span className="hidden sm:inline">Edit</span>
            </Button>
        ) : null;

    return (
        <>
            <PageHeader title={editing ? (hasProfile ? 'Edit agency profile' : 'Set up agency profile') : 'Agency profile'} actions={editAction} />
            <PageContent narrow={editing}>
                <ResourceView resource={resource} skeleton={<Skeleton variant="detail" />}>
                    {() => {
                        if (editing) {
                            return (
                                <AgencyProfileForm
                                    profile={profile}
                                    save={save}
                                    onSaved={handleSaved}
                                    onCancel={() => setEditing(false)}
                                />
                            );
                        }
                        if (!hasProfile) {
                            return (
                                <EmptyState
                                    icon={Landmark}
                                    title="Set up your agency profile"
                                    message={online ? 'Invoices use these details.' : `Invoices use these details. ${OFFLINE_HINT}`}
                                    action={
                                        <Button onClick={startEditing} disabled={!online}>
                                            Set up
                                        </Button>
                                    }
                                />
                            );
                        }
                        return (
                            <>
                                {!online && <p className="text-sm text-ink-muted">{OFFLINE_HINT}</p>}
                                <AgencyProfileView
                                    profile={profile}
                                    logoCard={<AgencyLogoCard profile={profile} onChange={handleLogoChange} />}
                                />
                            </>
                        );
                    }}
                </ResourceView>
            </PageContent>
        </>
    );
}
