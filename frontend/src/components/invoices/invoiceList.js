import { INVOICE_STATUS } from './invoiceStatus.js';

/** The InvoiceSummary items of a listInvoices() / listClientInvoices() result. */
function itemsOf(data) {
    return (data && Array.isArray(data.items) && data.items) || [];
}

const byText = (a, b) => (a || '').localeCompare(b || '', undefined, { sensitivity: 'base' });

/** A month's invoices in the server's order: clientName, then createdAt (re-sorted so joined pages stay in order). */
export function sortedMonthInvoices(data) {
    return [...itemsOf(data)].sort(
        (a, b) =>
            byText(a.clientName, b.clientName) ||
            String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
            String(a.id).localeCompare(String(b.id))
    );
}

/** A client's invoices, newest billing month first, then newest created first. */
export function sortedClientInvoices(data) {
    return [...itemsOf(data)].sort(
        (a, b) =>
            String(b.billingMonth || '').localeCompare(String(a.billingMonth || '')) ||
            String(b.createdAt || '').localeCompare(String(a.createdAt || '')) ||
            String(a.id).localeCompare(String(b.id))
    );
}

/** "INV-1042", or "Draft" while there is no number (list rows). */
export const invoiceRowTitle = (invoice) => (invoice && invoice.invoiceNumber) || 'Draft';

/**
 * Totals per currency, excluding Cancelled invoices: [{ currency, total }] sorted by currency code.
 * Added in integer cents so the sum has no floating-point drift.
 */
export function totalsByCurrency(invoices) {
    const cents = new Map();
    for (const inv of invoices) {
        if (inv.status === INVOICE_STATUS.CANCELLED) continue;
        const amount = Number(inv.total);
        if (!Number.isFinite(amount)) continue;
        const currency = inv.currency || '';
        cents.set(currency, (cents.get(currency) || 0) + Math.round(amount * 100));
    }
    return [...cents.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, c]) => ({ currency, total: c / 100 }));
}
