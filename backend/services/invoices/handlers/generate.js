'use strict';

const { handler, http, errors } = require('common');
const { invoiceDetails } = require('../utils/details');
const { generateDraft } = require('../utils/generate');
const { getClient, getInvoice } = require('../utils/store');
const { generateBody } = require('../validators/invoices');

/**
 * POST /invoices
 * Body { id: uuid, clientId: uuid, billingMonth: 'YYYY-MM' }.
 * 201 Invoice               new DRAFT with one calculated line per placement of the client active in the month
 *                           (billing rules: utils/billing.js); warnings list employees with Unmarked working days
 * 200 Invoice               a non-cancelled invoice already exists for this client and month (its id may differ
 *                           from the one sent), or an invoice with this id exists (idempotent retry, stored item)
 * 400 VALIDATION_FAILED     id, clientId or billingMonth missing / invalid
 * 404 CLIENT_NOT_FOUND
 * 409 NO_ACTIVE_PLACEMENTS  "This client has no placements active in 2026-11"; nothing is created
 * 409 TOO_MANY_PLACEMENTS   more than 300 placements active in the month (item size limit); nothing is created
 *
 * Works for archived clients too. The DRAFT's agency and client blocks are the current agency profile and client.
 * Order: validate, existing id (200), client (404), slot guard (200), calculate (409), one TransactWriteItems
 * (slot guard + invoice, both attribute_not_exists(id)); a lost race returns the winner's invoice (200).
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const input = generateBody(body);

    const stored = await getInvoice(input.id);
    if (stored) return http.ok(await invoiceDetails(stored));

    const client = await getClient(input.clientId);
    if (!client) throw errors.notFound('CLIENT_NOT_FOUND', 'Client not found');

    const { created, item } = await generateDraft({ id: input.id, client, billingMonth: input.billingMonth });
    const response = await invoiceDetails(item, client);
    return created ? http.created(response) : http.ok(response);
});
