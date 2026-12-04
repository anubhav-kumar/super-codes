'use strict';

const { handler, http } = require('common');
const { STATUS } = require('../models/invoice');
const { closeInvoice, invoiceDelete } = require('../utils/close');
const { pathInvoiceId, invoiceNotDraft } = require('../validators/invoices');

/**
 * DELETE /invoices/{invoiceId}
 * 204                      the DRAFT is removed (no body)
 * 404 INVOICE_NOT_FOUND    unknown id or not a UUID; also a retry after a successful delete
 * 409 INVOICE_NOT_DRAFT    ISSUED or CANCELLED invoices are never deleted (cancel an issued invoice instead)
 *
 * One TransactWriteItems (utils/close.js): Delete the invoice (if it is still the DRAFT read: status DRAFT and the
 * same updatedAt, so it cannot race an issue or an edit) + Delete the SLOT#<clientId>#<month> guard (if it still
 * points to this invoice), so a new draft can be generated for the client and month. A draft has no number, so no
 * NUMBER# guard or agency counter is involved.
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const id = pathInvoiceId(params);

    await closeInvoice(id, {
        check(stored) {
            if (stored.status !== STATUS.DRAFT) {
                throw invoiceNotDraft('Only a draft can be deleted. Cancel an issued invoice instead');
            }
        },
        write(stored) {
            return { item: invoiceDelete(stored, STATUS.DRAFT), result: null };
        },
    });
    return http.noContent();
});
