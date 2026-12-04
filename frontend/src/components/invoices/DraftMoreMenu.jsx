import { EllipsisVertical, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { deleteDraft } from '../../api/invoices.js';
import useMutation from '../../hooks/useMutation.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import { formatMoney } from '../../utils/format.js';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import IconButton from '../ui/IconButton.jsx';
import Sheet from '../ui/Sheet.jsx';
import { DELETE_OFFLINE_HINT, clientMonth, deleteStaleNotice } from './cancel.js';

const NETWORK_MESSAGE = "Couldn't reach the server. Check your connection and try again. Trying again is safe.";

/**
 * The overflow menu of a draft's header (F-38): a "More actions" button that opens a sheet with "Delete draft".
 * "Delete draft" asks first ("Delete this draft? You can generate it again.", danger) and calls
 * DELETE /invoices/{invoiceId}; the confirm button is busy while it runs. Online only: offline, or while the
 * screen shows a cached copy, the action stays visible but disabled with "Connect to the internet to delete this
 * draft."
 *   invoice   the draft on screen
 *   writable  false offline or on a cached copy
 *   onDeleted(invoice)  204, or 404 (already gone, e.g. a retry after a lost answer): the page drops it and leaves
 *   onStale(error, notice)  409 INVOICE_NOT_DRAFT (issued or cancelled meanwhile): the page says so and reloads
 * P-09 can add the PDF actions to this sheet.
 */
export default function DraftMoreMenu({ invoice, writable = false, onDeleted, onStale }) {
    const { online } = useOnlineStatus();
    const [menuOpen, setMenuOpen] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const remove = useMutation(() => deleteDraft(invoice.id));
    const canDelete = writable && online;

    function close() {
        if (remove.running) return;
        setMenuOpen(false);
        setConfirming(false);
    }

    async function confirmDelete() {
        if (remove.running) return;
        const res = await remove.run();
        const error = res.error;
        if (res.ok || (error && error.status === 404)) {
            setMenuOpen(false);
            setConfirming(false);
            onDeleted(invoice);
            return;
        }
        if (error && error.status === 409) {
            setMenuOpen(false);
            setConfirming(false);
            onStale(error, deleteStaleNotice(error));
        }
    }

    let deleteError = null;
    if (remove.error) deleteError = remove.error.offline ? NETWORK_MESSAGE : remove.error;

    return (
        <>
            <IconButton
                icon={EllipsisVertical}
                label="More actions"
                onClick={() => {
                    remove.reset();
                    setMenuOpen(true);
                }}
            />

            <Sheet open={menuOpen && !confirming} onClose={close} title="Draft invoice">
                <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-ink">Delete draft</h3>
                    <p className="text-sm text-ink-muted">
                        Removes this draft with its lines, other items and notes. You can generate a new draft for{' '}
                        {clientMonth(invoice) || 'this client and month'} afterwards.
                    </p>
                    {!canDelete && <p className="text-sm text-ink-muted">{DELETE_OFFLINE_HINT}</p>}
                    <Button
                        variant="danger"
                        icon={Trash2}
                        onClick={() => {
                            remove.reset();
                            setConfirming(true);
                        }}
                        disabled={!canDelete}
                        fullWidth
                    >
                        Delete draft
                    </Button>
                </div>
            </Sheet>

            <ConfirmDialog
                open={menuOpen && confirming}
                title="Delete this draft?"
                message="Delete this draft? You can generate it again."
                confirmLabel="Delete draft"
                cancelLabel="Keep draft"
                tone="danger"
                busy={remove.running}
                error={deleteError}
                confirmDisabled={!canDelete}
                onConfirm={confirmDelete}
                onCancel={close}
            >
                <p className="text-sm text-ink-muted">
                    {clientMonth(invoice)}, total {formatMoney(invoice.total, invoice.currency)}. This can't be undone.
                </p>
                {!canDelete && <p className="text-sm text-ink-muted">{DELETE_OFFLINE_HINT}</p>}
            </ConfirmDialog>
        </>
    );
}
