import { Archive, ArchiveRestore, EllipsisVertical } from 'lucide-react';
import { useState } from 'react';
import { setClientStatus } from '../../api/clients.js';
import useMutation from '../../hooks/useMutation.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import useToast from '../../hooks/useToast.js';
import FormError from '../form/FormError.jsx';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import IconButton from '../ui/IconButton.jsx';
import Sheet from '../ui/Sheet.jsx';
import { CLIENT_STATUS } from './clientList.js';

const OFFLINE_HINT = 'Connect to the internet to archive or restore this client.';

/**
 * The overflow menu of the client details header (F-17): a "More actions" button that opens a sheet with
 * "Archive client" (with a confirmation) or "Restore client". Online only: offline the action stays visible
 * but disabled. `onChanged()` runs after the API confirmed the new status, so the page can reload the client.
 */
export default function ClientStatusMenu({ client, onChanged }) {
    const toast = useToast();
    const { online } = useOnlineStatus();
    const [menuOpen, setMenuOpen] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const statusSave = useMutation((status) => setClientStatus(client.id, status));

    const archived = client.status === CLIENT_STATUS.ARCHIVED;

    function openMenu() {
        statusSave.reset();
        setMenuOpen(true);
    }

    function close() {
        if (statusSave.running) return;
        setMenuOpen(false);
        setConfirming(false);
    }

    async function changeStatus(status) {
        if (statusSave.running) return;
        const res = await statusSave.run(status);
        if (!res.ok) return;
        setMenuOpen(false);
        setConfirming(false);
        toast.show(status === CLIENT_STATUS.ARCHIVED ? 'Client archived' : 'Client restored');
        onChanged(res.data);
    }

    return (
        <>
            <IconButton icon={EllipsisVertical} label="More actions" onClick={openMenu} />

            <Sheet open={menuOpen && !confirming} onClose={statusSave.running ? undefined : close} title={client.companyName}>
                <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-ink">{archived ? 'Restore client' : 'Archive client'}</h3>
                    <p className="text-sm text-ink-muted">
                        {archived
                            ? 'It moves back to the Active list and can get new contracts again.'
                            : "It moves to the Archived list and can't get new contracts. Contracts and invoices stay. You can restore it later."}
                    </p>
                    {!online && <p className="text-sm text-ink-muted">{OFFLINE_HINT}</p>}
                    {archived && <FormError error={statusSave.error} />}
                    {archived ? (
                        <Button
                            icon={ArchiveRestore}
                            onClick={() => changeStatus(CLIENT_STATUS.ACTIVE)}
                            loading={statusSave.running}
                            disabled={!online}
                            fullWidth
                        >
                            Restore
                        </Button>
                    ) : (
                        <Button
                            variant="secondary"
                            icon={Archive}
                            onClick={() => {
                                statusSave.reset();
                                setConfirming(true);
                            }}
                            disabled={!online}
                            fullWidth
                        >
                            Archive
                        </Button>
                    )}
                </div>
            </Sheet>

            <ConfirmDialog
                open={menuOpen && confirming}
                title={`Archive ${client.companyName}?`}
                message="It moves to the Archived list. Contracts and invoices stay."
                confirmLabel="Archive"
                busy={statusSave.running}
                error={statusSave.error}
                confirmDisabled={!online}
                onConfirm={() => changeStatus(CLIENT_STATUS.ARCHIVED)}
                onCancel={close}
            >
                {!online && <p className="text-sm text-ink-muted">{OFFLINE_HINT}</p>}
            </ConfirmDialog>
        </>
    );
}
