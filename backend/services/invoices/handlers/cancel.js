'use strict';

const { handler, http } = require('common');
const { STATUS } = require('../models/invoice');
const { closeInvoice, invoiceUpdate } = require('../utils/close');
const { invoiceDetails } = require('../utils/details');
const { nextUpdatedAt } = require('../utils/draft');
const { pathInvoiceId, cancelBody, invoiceNotIssued } = require('../validators/invoices');

/**
 * POST /invoices/{invoiceId}/cancel
 * Body { reason: string, 1-500 characters after trim }   (required; stored trimmed)
 * 200 Invoice              status CANCELLED, cancelReason, cancelledAt (= updatedAt); invoiceNumber, issueDate,
 *                          dueDate, lines, totals and the agency / client snapshots are unchanged
 * 400 VALIDATION_FAILED    reason missing, blank, not a string or longer than 500 characters
 * 404 INVOICE_NOT_FOUND    unknown id or not a UUID (checked before the body)
 * 409 INVOICE_NOT_ISSUED   a DRAFT ("delete it instead") or already CANCELLED (also a retry after success)
 *
 * One TransactWriteItems (utils/close.js): Update the invoice to CANCELLED (if it is still the ISSUED invoice read)
 * + Delete the SLOT#<clientId>#<month> guard (if it still points to this invoice), so a new draft can be generated
 * for the client and month. The NUMBER# guard stays: the number is never reused. cancelledBy = the signed-in user's
 * id (stored, not returned).
 */
module.exports.handler = handler.wrap(async ({ params, body, user }) => {
    const id = pathInvoiceId(params);
    const { reason } = cancelBody(body);

    const item = await closeInvoice(id, {
        check(stored) {
            if (stored.status !== STATUS.ISSUED) throw invoiceNotIssued(stored.status);
        },
        write(stored) {
            const now = nextUpdatedAt(stored.updatedAt);
            const set = {
                status: STATUS.CANCELLED,
                cancelReason: reason,
                cancelledAt: now,
                ...(user && user.id ? { cancelledBy: user.id } : {}),
                updatedAt: now,
            };
            return { item: invoiceUpdate(stored, STATUS.ISSUED, set), result: { ...stored, ...set } };
        },
    });
    return http.ok(await invoiceDetails(item));
});
