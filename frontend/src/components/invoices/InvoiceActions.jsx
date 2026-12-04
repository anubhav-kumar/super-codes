import { Ban, FileCheck, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import Button from '../ui/Button.jsx';
import CancelDialog from './CancelDialog.jsx';
import { cancelStaleNotice } from './cancel.js';
import DraftMoreMenu from './DraftMoreMenu.jsx';
import { rememberChangedInvoice } from './invoiceChanges.js';
import { INVOICE_STATUS } from './invoiceStatus.js';
import InvoicePdfActions from './InvoicePdfActions.jsx';
import IssueDialog from './IssueDialog.jsx';
import { issueBlocker, issueStaleNotice } from './issue.js';
import RecalculateDialog, { RecalculateSummary } from './RecalculateDialog.jsx';

/**
 * The invoice details header actions: the one place every later invoice action is added, so the header stays a
 * single row (PageHeader shows up to two actions on phones; put the rest in an overflow menu).
 *
 * Built so far:
 *   - DRAFT: F-36 "Recalculate" (icon only on phones). It asks first (RecalculateDialog), then shows what changed
 *     (RecalculateSummary) and hands the returned Invoice to the page. "Add item" sits on the "Other items" card
 *     (InvoiceLines `manualActions`) and "Edit notes" on the Notes card (InvoiceNotes `actions`), both wired by the
 *     page.
 *   - DRAFT: F-37 "Issue" (primary, last). It opens IssueDialog (issue date, what will happen, busy while it runs)
 *     and hands the issued Invoice to the page with the toast "Invoice INV-1042 issued". It is disabled offline, on a
 *     cached copy, when the draft has no lines and when the agency profile was never saved (issueBlocker); the page
 *     shows the reason ("Add at least one line to issue." / an Alert with "Open agency profile").
 *   - DRAFT: F-38 "More actions" overflow (DraftMoreMenu, last) with "Delete draft" (danger confirm "Delete this
 *     draft? You can generate it again."). On 204 or 404 (already gone) it calls onDeleted(invoice); on 409
 *     INVOICE_NOT_DRAFT onStale(error, notice).
 *   - ISSUED: F-38 "Cancel invoice" (danger) opens CancelDialog (required reason, 500-character counter). The
 *     cancelled Invoice is remembered for the lists (invoiceChanges.js) and handed to the page with the toast
 *     "Invoice INV-1042 cancelled". 404 / 409 INVOICE_NOT_ISSUED: onStale(error, notice).
 *   - CANCELLED: no header action; the page's "Cancelled" Alert offers "Generate new draft" (F-32 form).
 *   - Every status: P-09 InvoicePdfActions (first): F-39 "Download PDF" and F-40 "Share PDF" (both icon only on phones; Share only where files can be shared).
 *     It also works offline and on a cached copy.
 * Every action except the PDF is online only: disabled offline; the page shows "Connect to the internet to …".
 *
 *   invoice    the Invoice on screen
 *   editable   false offline or while the screen shows a cached copy (draft writes are disabled)
 *   writable   online and not a cached copy (F-38 cancel and delete)
 *   onChanged(invoice, message)  a write succeeded: the page shows the returned Invoice, toasts and reloads
 *   onDeleted(invoice)  the draft was deleted (or was already gone): the page drops it and leaves
 *   onStale(error, notice)  409 / 404 on a write: the page says so (notice { title, tone, message, gone } when the
 *                   action has its own wording, else the F-36 "Not saved" text) and reloads
 */
export default function InvoiceActions({ invoice, editable = false, writable = false, onChanged, onDeleted, onStale }) {
    const [confirming, setConfirming] = useState(false);
    const [summary, setSummary] = useState(null);
    const [issuing, setIssuing] = useState(false);
    const [cancelling, setCancelling] = useState(false);

    if (!invoice) return null;
    const draft = invoice.status === INVOICE_STATUS.DRAFT;
    const canIssue = draft && editable && !issueBlocker(invoice);
    const issued = invoice.status === INVOICE_STATUS.ISSUED;

    return (
        <>
            <InvoicePdfActions invoice={invoice} />
            {draft && (
                <Button
                    size="sm"
                    variant="secondary"
                    icon={RefreshCw}
                    onClick={() => setConfirming(true)}
                    disabled={!editable}
                    aria-label="Recalculate"
                >
                    <span className="sr-only sm:not-sr-only">Recalculate</span>
                </Button>
            )}
            {draft && (
                <Button size="sm" variant="primary" icon={FileCheck} onClick={() => setIssuing(true)} disabled={!canIssue}>
                    Issue
                </Button>
            )}
            {draft && <DraftMoreMenu invoice={invoice} writable={writable} onDeleted={onDeleted} onStale={onStale} />}
            {issued && (
                <Button size="sm" variant="danger" icon={Ban} onClick={() => setCancelling(true)} disabled={!writable}>
                    Cancel invoice
                </Button>
            )}
            {confirming && draft && (
                <RecalculateDialog
                    invoice={invoice}
                    onCancel={() => setConfirming(false)}
                    onStale={(error) => {
                        setConfirming(false);
                        if (onStale) onStale(error);
                    }}
                    onDone={(after, before) => {
                        setConfirming(false);
                        if (onChanged) onChanged(after, 'Recalculated');
                        if (after) setSummary({ before, after });
                    }}
                />
            )}
            {issuing && draft && (
                <IssueDialog
                    invoice={invoice}
                    onCancel={() => setIssuing(false)}
                    onStale={(error) => {
                        setIssuing(false);
                        if (onStale) onStale(error, issueStaleNotice(error));
                    }}
                    onDone={(issued) => {
                        setIssuing(false);
                        const number = issued && issued.invoiceNumber;
                        if (onChanged) onChanged(issued, number ? `Invoice ${number} issued` : 'Invoice issued');
                    }}
                />
            )}
            {cancelling && issued && (
                <CancelDialog
                    invoice={invoice}
                    onCancel={() => setCancelling(false)}
                    onStale={(error) => {
                        setCancelling(false);
                        if (onStale) onStale(error, cancelStaleNotice(error));
                    }}
                    onDone={(cancelled) => {
                        setCancelling(false);
                        if (cancelled) rememberChangedInvoice(cancelled);
                        const number = (cancelled && cancelled.invoiceNumber) || invoice.invoiceNumber;
                        if (onChanged) onChanged(cancelled, number ? `Invoice ${number} cancelled` : 'Invoice cancelled');
                    }}
                />
            )}
            {summary && <RecalculateSummary before={summary.before} after={summary.after} onClose={() => setSummary(null)} />}
        </>
    );
}
