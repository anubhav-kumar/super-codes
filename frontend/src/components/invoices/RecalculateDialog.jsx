import { recalculateInvoice } from '../../api/invoices.js';
import useMutation from '../../hooks/useMutation.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import Sheet from '../ui/Sheet.jsx';
import { isStaleWrite, recalculationChanges } from './draftEdit.js';

/**
 * "Recalculate" confirmation (F-36). Calls POST /invoices/{invoiceId}/recalculate, which rebuilds the calculated
 * lines (and the client name, currency, tax and totals) from the latest attendance, placements and client
 * settings, and keeps the other items and notes. Online only: offline the confirm button is disabled with a hint.
 *   invoice  the draft on screen (kept as "before" for the change summary)
 *   onDone(invoice, before)  the Invoice the API returned; the page shows it and opens RecalculateSummary
 *   onStale(error)  409 INVOICE_NOT_DRAFT / 404: the page closes the dialog, says so and reloads
 *   onCancel()
 * 409 TOO_MANY_PLACEMENTS (draft unchanged) and other errors stay in the dialog.
 */
export default function RecalculateDialog({ invoice, onDone, onStale, onCancel }) {
    const { online } = useOnlineStatus();
    const run = useMutation(() => recalculateInvoice(invoice.id));

    async function confirm() {
        if (run.running) return;
        const res = await run.run();
        if (res.ok) onDone(res.data, invoice);
        else if (isStaleWrite(res.error)) onStale(res.error);
    }

    return (
        <ConfirmDialog
            open
            title="Recalculate this draft?"
            message="The employee lines are built again from the latest attendance, placements and client tax settings. Other items and notes are kept."
            confirmLabel="Recalculate"
            busy={run.running}
            error={run.error}
            confirmDisabled={!online}
            onConfirm={confirm}
            onCancel={() => {
                if (!run.running) onCancel();
            }}
        >
            {Array.isArray(invoice.manualLines) && invoice.manualLines.length > 0 && (
                <p className="text-sm text-ink-muted">
                    If the client's billing currency changed, the invoice moves to the new currency. Other items keep
                    their amounts as entered, without conversion.
                </p>
            )}
            {!online && <p className="text-sm text-ink-muted">Connect to the internet to recalculate.</p>}
        </ConfirmDialog>
    );
}

function Group({ title, rows }) {
    if (!rows.length) return null;
    return (
        <div>
            <h3 className="text-sm font-semibold text-ink">{title}</h3>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink tabular-nums">
                {rows.map((text) => (
                    <li key={text} className="break-words">
                        {text}
                    </li>
                ))}
            </ul>
        </div>
    );
}

/**
 * What the recalculation changed, from the invoice before and the Invoice the API returned (draftEdit
 * recalculationChanges): client name, currency, tax, employee lines added / removed / changed, Unmarked days and
 * totals. "Nothing changed" when they are the same. Display only.
 */
export function RecalculateSummary({ before, after, onClose }) {
    const changes = recalculationChanges(before, after);
    return (
        <Sheet
            open
            onClose={onClose}
            title="Recalculated"
            footer={
                <Button variant="primary" onClick={onClose}>
                    Done
                </Button>
            }
        >
            {changes.changed ? (
                <div className="space-y-4">
                    <Group title="Invoice" rows={changes.items.map((i) => i.text)} />
                    <Group title={`Lines added (${changes.lines.added.length})`} rows={changes.lines.added} />
                    <Group title={`Lines removed (${changes.lines.removed.length})`} rows={changes.lines.removed} />
                    <Group title={`Lines changed (${changes.lines.changed.length})`} rows={changes.lines.changed} />
                    <Group title="Totals" rows={changes.totals} />
                    <p className="text-sm text-ink-muted">Other items and notes were kept.</p>
                </div>
            ) : (
                <p className="text-sm text-ink">
                    Nothing changed. The lines already matched the latest attendance, placements and client tax settings.
                </p>
            )}
        </Sheet>
    );
}
