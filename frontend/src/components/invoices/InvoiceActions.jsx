import { FileCheck, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import Button from '../ui/Button.jsx';
import { INVOICE_STATUS } from './invoiceStatus.js';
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
 * Planned slots (frontend plan section 5, "Invoice details"):
 *   - DRAFT:
 *       F-38 "Delete" (overflow, danger): "Delete this draft? You can generate it again."
 *   - ISSUED: F-38 "Cancel invoice" (danger, CancelDialog with a required reason).
 *   - Every status: P-09 <InvoicePdfActions invoice={invoice} /> (F-39 Download, F-40 Share).
 * Every action except the PDF is online only: disabled offline; the page shows "Connect to the internet to …".
 *
 *   invoice    the Invoice on screen
 *   editable   false offline or while the screen shows a cached copy (draft writes are disabled)
 *   onChanged(invoice, message)  a write succeeded: the page shows the returned Invoice, toasts and reloads
 *   onStale(error, notice)  409 / 404 on a write: the page says so (notice { title, tone, message, gone } when the
 *                   action has its own wording, else the F-36 "Not saved" text) and reloads
 */
export default function InvoiceActions({ invoice, editable = false, onChanged, onStale }) {
    const [confirming, setConfirming] = useState(false);
    const [summary, setSummary] = useState(null);
    const [issuing, setIssuing] = useState(false);

    if (!invoice) return null;
    const draft = invoice.status === INVOICE_STATUS.DRAFT;
    const canIssue = draft && editable && !issueBlocker(invoice);

    return (
        <>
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
            {summary && <RecalculateSummary before={summary.before} after={summary.after} onClose={() => setSummary(null)} />}
        </>
    );
}
