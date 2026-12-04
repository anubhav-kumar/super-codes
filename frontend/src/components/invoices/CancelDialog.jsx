import { useRef, useState } from 'react';
import { CANCEL_REASON_MAX, cancelInvoice } from '../../api/invoices.js';
import useMutation from '../../hooks/useMutation.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import { formatMoney } from '../../utils/format.js';
import TextArea from '../form/TextArea.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import { CANCEL_OFFLINE_HINT, clientMonth, isCancelStale } from './cancel.js';
import { invoiceTitle } from './invoiceStatus.js';

const NETWORK_MESSAGE =
    "Couldn't reach the server. Check your connection and try again. Trying again is safe: an invoice is cancelled only once.";

/**
 * "Cancel invoice" confirmation (F-38, ISSUED invoices). Asks for a required reason (1-500 characters after trim,
 * with a character counter) and says what happens: the invoice is marked Cancelled and keeps its number, which is
 * never used again, and a new draft can then be generated for the same client and month.
 * Calls POST /invoices/{invoiceId}/cancel; "Cancel invoice" is busy while it runs (no double submit) and disabled
 * offline with "Connect to the internet to cancel this invoice." The other button says "Keep invoice", so the two
 * meanings of "Cancel" never sit side by side.
 *   invoice  the issued Invoice on screen
 *   onDone(invoice | null)  the cancelled Invoice the API returned; null when a retry after a lost answer was told
 *                   "already cancelled" (the page reloads to show it)
 *   onStale(error)  404, or 409 INVOICE_NOT_ISSUED not caused by our own earlier try: the page closes the dialog,
 *                   says so and reloads
 *   onCancel()
 * A 400 on `reason` shows on the field; a network failure stays in the dialog.
 */
export default function CancelDialog({ invoice, onDone, onStale, onCancel }) {
    const { online } = useOnlineStatus();
    const [reason, setReason] = useState('');
    const [reasonError, setReasonError] = useState(null);
    const cancel = useMutation((text) => cancelInvoice(invoice.id, text));
    // True once a try ended without an answer: the server may have cancelled it already.
    const maybeSent = useRef(false);

    const number = invoiceTitle(invoice);
    const fieldError = reasonError || cancel.fieldErrors.reason || null;
    let generalError = null;
    if (cancel.error && !cancel.fieldErrors.reason) generalError = cancel.error.offline ? NETWORK_MESSAGE : cancel.error;

    async function confirm() {
        if (cancel.running) return;
        const text = reason.trim();
        if (!text) {
            setReasonError('Enter a reason');
            return;
        }
        if (text.length > CANCEL_REASON_MAX) {
            setReasonError(`Use at most ${CANCEL_REASON_MAX} characters`);
            return;
        }
        setReasonError(null);
        const res = await cancel.run(text);
        if (res.ok) {
            onDone(res.data);
            return;
        }
        const error = res.error;
        if (error && error.offline) {
            maybeSent.current = true;
            return;
        }
        if (maybeSent.current && error && error.status === 409 && error.code === 'INVOICE_NOT_ISSUED') {
            onDone(null);
            return;
        }
        if (isCancelStale(error)) onStale(error);
    }

    return (
        <ConfirmDialog
            open
            title={`Cancel invoice ${number}?`}
            message={`${clientMonth(invoice)}, total ${formatMoney(invoice.total, invoice.currency)}.`}
            confirmLabel="Cancel invoice"
            cancelLabel="Keep invoice"
            tone="danger"
            busy={cancel.running}
            error={generalError}
            confirmDisabled={!online}
            onConfirm={confirm}
            onCancel={() => {
                if (!cancel.running) onCancel();
            }}
        >
            <TextArea
                label="Reason"
                name="reason"
                required
                value={reason}
                onChange={(value) => {
                    setReason(value);
                    setReasonError(null);
                }}
                error={fieldError}
                hint={`${reason.length} /${CANCEL_REASON_MAX} characters`}
                maxLength={CANCEL_REASON_MAX}
                rows={3}
                disabled={cancel.running}
                placeholder="For example: wrong billing month"
            />

            <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
                <li>The invoice is marked Cancelled and stays in the Cancelled list, with this reason.</li>
                <li>It keeps its number {number}. Numbers are never used again.</li>
                <li>You can then generate a new draft for {clientMonth(invoice) || 'this client and month'}.</li>
            </ul>

            {!online && <p className="text-sm text-ink-muted">{CANCEL_OFFLINE_HINT}</p>}
        </ConfirmDialog>
    );
}
