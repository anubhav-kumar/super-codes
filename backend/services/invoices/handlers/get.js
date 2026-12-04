'use strict';

const { handler, http } = require('common');
const { invoiceDetails } = require('../utils/details');
const { getInvoice } = require('../utils/store');
const { invoiceNotFound, pathInvoiceId } = require('../validators/invoices');

/**
 * GET /invoices/{invoiceId}
 * 200 Invoice              the same object POST /invoices returns (models/invoice.toInvoice via utils/details):
 *                          DRAFT: agency and client blocks read live (agency profile + client item);
 *                          ISSUED / CANCELLED: the snapshots stored at issue, no other table is read.
 *                          clientName, currency, taxLabel/taxRate, lines, totals and warnings are always the
 *                          invoice's own stored values (as in the list, F-34), so list and details agree.
 * 404 INVOICE_NOT_FOUND    unknown id, an id that is not a UUID, or a guard item id (SLOT#..., NUMBER#...)
 *
 * One consistent GetItem on invoices (plus, for a DRAFT, GetItem agency and GetItem client in parallel), so an
 * invoice is readable right after it was generated or changed.
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const item = await getInvoice(pathInvoiceId(params));
    if (!item) throw invoiceNotFound();
    return http.ok(await invoiceDetails(item));
});
