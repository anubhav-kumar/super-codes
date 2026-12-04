/** F-38 Cancel an issued invoice or delete a draft: shared texts, links and the page notices for 409 / 404. */

export const CANCEL_OFFLINE_HINT = 'Connect to the internet to cancel this invoice.';
export const DELETE_OFFLINE_HINT = 'Connect to the internet to delete this draft.';

/** "/invoices/new?clientId=…&month=…": the F-32 "New invoice" form preset for this invoice's client and month. */
export function newDraftPath(invoice) {
    const params = new URLSearchParams();
    if (invoice && invoice.clientId) params.set('clientId', invoice.clientId);
    if (invoice && invoice.billingMonth) params.set('month', invoice.billingMonth);
    const query = params.toString();
    return query ? `/invoices/new?${query}` : '/invoices/new';
}

/** "Acme Arabia · 2026-11" (or whichever part is known). */
export const clientMonth = (invoice) => [invoice && invoice.clientName, invoice && invoice.billingMonth].filter(Boolean).join(' · ');

const withServerMessage = (error, text) => {
    const server = error && error.message ? error.message.trim().replace(/\.?$/, '. ') : '';
    return `${server}${text}`;
};

/**
 * True when a cancel failed because the invoice is not what the screen shows any more: 404 (deleted) or 409
 * INVOICE_NOT_ISSUED (a draft, or cancelled meanwhile). The page closes the dialog, says so and reloads.
 */
export function isCancelStale(error) {
    if (!error || error.offline) return false;
    return error.status === 404 || error.status === 409;
}

/** The page notice ({ title, tone, message, gone }) for a stale cancel (see isCancelStale). */
export function cancelStaleNotice(error) {
    if (error && error.status === 404) {
        return {
            title: 'Not saved',
            tone: 'danger',
            message: 'This invoice no longer exists. Nothing was cancelled.',
            gone: true,
        };
    }
    return {
        title: 'Not saved',
        tone: 'danger',
        message: withServerMessage(error, 'Someone changed this invoice meanwhile. Nothing was cancelled. The latest version is shown below.'),
        gone: false,
    };
}

/** The page notice for a delete answered 409 INVOICE_NOT_DRAFT (issued or cancelled meanwhile). */
export function deleteStaleNotice(error) {
    return {
        title: 'Not saved',
        tone: 'danger',
        message: withServerMessage(
            error,
            'This invoice is no longer a draft: it was issued or cancelled meanwhile. Nothing was deleted. The latest version is shown below.'
        ),
        gone: false,
    };
}
