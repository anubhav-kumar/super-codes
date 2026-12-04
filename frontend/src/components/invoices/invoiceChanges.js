import { getSession, subscribeSession } from '../../auth/session.js';
import { INVOICE_STATUS } from './invoiceStatus.js';

/**
 * Invoice changes made on this device (F-38) that the invoice lists may not show yet. The lists (GET /invoices) read
 * an eventually consistent index, and offline they come from the service worker cache, so right after a delete or a
 * cancel they can still show the deleted draft, or the invoice as Issued.
 *   - deleted:   ids of drafts removed with DELETE (or answered 404). An invoice id is never used again, so they stay
 *                hidden for the whole session.
 *   - cancelled: the Invoice returned by POST …/cancel. A listed copy older than it (updatedAt) shows its status,
 *                number, dates and totals instead, for CHANGE_TTL_MS; after that the lists have caught up.
 * Memory only, never stored, and cleared when the user signs out.
 */
const CHANGE_TTL_MS = 60 * 1000;

const deleted = new Set();
const changed = new Map(); // id -> { invoice, at }

subscribeSession(() => {
    if (!getSession()) {
        deleted.clear();
        changed.clear();
    }
});

const SUMMARY_FIELDS = [
    'clientName',
    'status',
    'invoiceNumber',
    'issueDate',
    'dueDate',
    'currency',
    'subtotal',
    'taxAmount',
    'total',
    'updatedAt',
];

/** Remembers a deleted invoice id (DELETE /invoices/{id} -> 204, or 404 on any call). */
export function rememberDeletedInvoice(invoiceId) {
    if (!invoiceId) return;
    deleted.add(invoiceId);
    changed.delete(invoiceId);
}

/** Remembers an Invoice returned by a change (F-38 cancel), so the lists show it before their index catches up. */
export function rememberChangedInvoice(invoice) {
    if (!invoice || !invoice.id) return;
    changed.set(invoice.id, { invoice, at: Date.now() });
}

export const isInvoiceDeleted = (invoiceId) => deleted.has(invoiceId);

function changeOf(invoiceId) {
    const entry = changed.get(invoiceId);
    if (!entry) return null;
    if (entry.at < Date.now() - CHANGE_TTL_MS) {
        changed.delete(invoiceId);
        return null;
    }
    return entry.invoice;
}

/** The InvoiceSummary as it is after this device's change, or the item itself when the list is as new. */
function patched(item) {
    const invoice = changeOf(item.id);
    if (!invoice || String(item.updatedAt || '') >= String(invoice.updatedAt || '')) return item;
    const out = { ...item };
    for (const field of SUMMARY_FIELDS) if (invoice[field] !== undefined) out[field] = invoice[field];
    return out;
}

/**
 * A listInvoices() / listClientInvoices() result ({ items }) with this device's changes applied: deleted drafts
 * left out, cancelled invoices shown as Cancelled. Returns the same object when nothing applies.
 */
export function withInvoiceChanges(data) {
    if (!data || !Array.isArray(data.items) || (deleted.size === 0 && changed.size === 0)) return data;
    return { ...data, items: data.items.filter((item) => !deleted.has(item.id)).map(patched) };
}

/**
 * The F-33 "Generate drafts" result kept in history state, with deleted drafts left out of "Drafts created" and
 * "Skipped: invoice already exists", and cancelled ones shown as Cancelled. Same object when nothing applies.
 */
export function withResultChanges(result) {
    if (!result || (deleted.size === 0 && changed.size === 0)) return result;
    const keep = (rows) => (Array.isArray(rows) ? rows.filter((r) => !r || !deleted.has(r.invoiceId)) : rows);
    const existing = keep(result.skippedExisting);
    return {
        ...result,
        created: keep(result.created),
        skippedExisting: Array.isArray(existing)
            ? existing.map((r) => {
                  const invoice = r && changeOf(r.invoiceId);
                  return invoice && invoice.status === INVOICE_STATUS.CANCELLED ? { ...r, status: invoice.status } : r;
              })
            : existing,
    };
}
