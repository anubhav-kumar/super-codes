/** Invoice status values from the API. */
export const INVOICE_STATUS = { DRAFT: 'DRAFT', ISSUED: 'ISSUED', CANCELLED: 'CANCELLED' };

const BADGES = {
    DRAFT: { label: 'Draft', tone: 'warning' },
    ISSUED: { label: 'Issued', tone: 'success' },
    CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

/** { label, tone } for StatusBadge: Draft = warning, Issued = success, Cancelled = neutral. */
export function invoiceStatusBadge(invoice) {
    return BADGES[invoice && invoice.status] || { label: (invoice && invoice.status) || 'Unknown', tone: 'neutral' };
}

/** "INV-1042", or "Draft invoice" while there is no number. */
export function invoiceTitle(invoice) {
    return (invoice && invoice.invoiceNumber) || 'Draft invoice';
}

/** "/invoices/<id>" */
export const invoicePath = (id) => `/invoices/${encodeURIComponent(id)}`;
