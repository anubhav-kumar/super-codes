import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signOut as signOutOnServer } from '../api/auth.js';
import { signOut } from '../auth/session.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import { APP_NAME } from '../config.js';
import useOutbox from '../hooks/useOutbox.js';

/** The server call must not hold up signing out on a slow network. */
const SERVER_SIGN_OUT_TIMEOUT_MS = 5000;

/** Unsynced changes in the outbox. An attendance item counts each of its cells. */
function countUnsynced(items) {
    let count = 0;
    let allAttendance = items.length > 0;
    for (const item of items) {
        const meta = item.meta || {};
        if (meta.kind === 'attendance') {
            count += Array.isArray(meta.cells) && meta.cells.length > 0 ? meta.cells.length : 1;
        } else {
            count += 1;
            allAttendance = false;
        }
    }
    return { count, allAttendance };
}

function unsyncedMessage({ count, allAttendance }) {
    const noun = `${allAttendance ? 'attendance ' : ''}${count === 1 ? 'change' : 'changes'}`;
    const verb = count === 1 ? "hasn't" : "haven't";
    return `${count} ${noun} ${verb} synced yet. Signing out deletes them from this device. Connect to the internet and wait for them to sync first.`;
}

async function endServerSession() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SERVER_SIGN_OUT_TIMEOUT_MS);
    try {
        await signOutOnServer({ signal: controller.signal });
    } catch {
        // Offline, slow or failing: the device signs out anyway.
    } finally {
        clearTimeout(timer);
    }
}

/** Sign out (F-02, /sign-out). Works offline: the server session is ended when it can be. */
export default function SignOutPage() {
    const navigate = useNavigate();
    const { items } = useOutbox();
    const [running, setRunning] = useState(false);
    const unsynced = countUnsynced(items);

    const cancel = () => {
        // Go back when there is an app screen to go back to, else home.
        if (window.history.state && window.history.state.idx > 0) navigate(-1);
        else navigate('/', { replace: true });
    };

    async function handleSignOut() {
        if (running) return;
        setRunning(true);
        await endServerSession();
        // Drops the token, then deletes every runtime cache and all IndexedDB data, including the outbox.
        await signOut();
        navigate('/sign-in', { replace: true });
    }

    return (
        <>
            <PageHeader title="Sign out" />
            <PageContent narrow>
                <Card>
                    <div className="space-y-4">
                        <p className="text-base font-semibold text-ink">Sign out of {APP_NAME}?</p>
                        {unsynced.count > 0 && <Alert tone="warning">{unsyncedMessage(unsynced)}</Alert>}
                        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <Button variant="secondary" onClick={cancel} disabled={running}>
                                Cancel
                            </Button>
                            <Button variant={unsynced.count > 0 ? 'danger' : 'primary'} onClick={handleSignOut} loading={running}>
                                Sign out
                            </Button>
                        </div>
                    </div>
                </Card>
            </PageContent>
        </>
    );
}
