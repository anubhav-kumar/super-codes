/**
 * The invoice details header actions: the one place every later invoice action is added, so the header stays a
 * single row (PageHeader shows up to two actions on phones; put the rest in an overflow menu).
 *
 * F-35 builds no action. Planned slots (frontend plan section 5, "Invoice details"):
 *   - DRAFT:
 *       F-37 "Issue" (primary, IssueDialog; busy while it runs; disabled with "Add at least one line to issue."
 *            when there are no calculated and no manual lines).
 *       F-36 "Recalculate" (no confirm, toast "Recalculated"). "Add item" sits on the "Other items" card
 *            (InvoiceLines `manualActions`) and "Edit notes" on the Notes card (InvoiceNotes `actions`).
 *       F-38 "Delete" (overflow, danger): "Delete this draft? You can generate it again."
 *   - ISSUED: F-38 "Cancel invoice" (danger, CancelDialog with a required reason).
 *   - Every status: P-09 <InvoicePdfActions invoice={invoice} /> (F-39 Download, F-40 Share).
 * Every action except the PDF is online only: disabled offline with "Connect to the internet to …".
 * Props for those features: `invoice` (the shown Invoice) and, once a write exists, a callback that hands the
 * Invoice the API returns back to the page so it shows the server's totals.
 */
export default function InvoiceActions() {
    return null;
}
