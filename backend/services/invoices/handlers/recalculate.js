'use strict';

const { handler, http, errors, ids, logger } = require('common');
const { MAX_CALCULATED_LINES } = require('../models/invoice');
const { totals } = require('../utils/billing');
const { calculateClientMonth } = require('../utils/calculate');
const { invoiceDetails } = require('../utils/details');
const { changeDraft } = require('../utils/draft');
const { getClient } = require('../utils/store');
const { pathInvoiceId } = require('../validators/invoices');

/**
 * POST /invoices/{invoiceId}/recalculate
 * Body: none (ignored; a body that is not a JSON object is 400 INVALID_JSON like every route).
 * 200 Invoice               rebuilt from the latest data, as POST /invoices (F-32) calculates a new draft:
 *                           calculatedLines and warnings (placements active in the month, their contracts and
 *                           employees, the client-month attendance), clientName, currency, taxLabel and taxRate
 *                           (from the client), subtotal / taxAmount / total and calculatedAt.
 *                           manualLines and notes are kept unchanged. A placement that was already on the
 *                           invoice keeps its calculated lineId; a new one gets a new lineId.
 *                           No placements active in the month any more: calculatedLines = [], warnings = []
 *                           (no error; the draft keeps its manual lines).
 * 404 INVOICE_NOT_FOUND     unknown id, an id that is not a UUID, or deleted meanwhile
 * 409 INVOICE_NOT_DRAFT     the invoice is ISSUED or CANCELLED (also when that happens while this request runs)
 * 409 TOO_MANY_PLACEMENTS   more than 300 placements active in the month (item size limit, as in F-32); the
 *                           draft is left unchanged   (not in the planned contract)
 *
 * One UpdateItem conditional on status = DRAFT and the updatedAt that was read (utils/draft.changeDraft): a
 * concurrent issue / cancel / delete is never overwritten, and a concurrent edit makes it read and calculate again.
 * Placements and attendance are read from GSIs (eventually consistent): a change made a moment ago may need
 * another recalculation.
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const id = pathInvoiceId(params);
    let latestClient = null;

    const updated = await changeDraft(id, async (stored) => {
        const [client, calculation] = await Promise.all([
            getClient(stored.clientId),
            calculateClientMonth(stored.clientId, stored.billingMonth),
        ]);
        if (calculation.calculatedLines.length > MAX_CALCULATED_LINES) {
            throw errors.conflict(
                'TOO_MANY_PLACEMENTS',
                `This client has more than ${MAX_CALCULATED_LINES} placements active in ${stored.billingMonth}`
            );
        }

        // Clients are archived, never deleted; if the item cannot be read, keep the invoice's own client values.
        if (!client) logger.warn('recalculate: client not found, keeping stored client values', { invoiceId: id });
        latestClient = client;
        const source = client
            ? {
                  clientName: client.companyName,
                  currency: client.billingCurrency,
                  taxLabel: client.taxLabel,
                  taxRate: Number(client.taxRate),
              }
            : {
                  clientName: stored.clientName,
                  currency: stored.currency,
                  taxLabel: stored.taxLabel,
                  taxRate: Number(stored.taxRate),
              };

        // Keep the lineId of a placement that was already on the invoice (stable keys for the frontend).
        const previousLineIds = new Map((stored.calculatedLines || []).map((line) => [line.placementId, line.lineId]));
        const calculatedLines = calculation.calculatedLines.map((line) => ({
            ...line,
            lineId: previousLineIds.get(line.placementId) || line.lineId,
        }));
        const manualLines = stored.manualLines || [];

        return {
            ...source,
            calculatedLines,
            warnings: calculation.warnings,
            ...totals({ calculatedLines, manualLines, taxRate: source.taxRate }),
            calculatedAt: ids.nowIso(),
        };
    });

    return http.ok(await invoiceDetails(updated, latestClient));
});
