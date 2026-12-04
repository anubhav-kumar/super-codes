'use strict';

const { handler, http } = require('common');
const { validationFailed } = require('common/errors');
const { manualLineAmount, totals } = require('../utils/billing');
const { invoiceDetails } = require('../utils/details');
const { changeDraft } = require('../utils/draft');
const { pathInvoiceId, updateBody } = require('../validators/invoices');

/**
 * PUT /invoices/{invoiceId}
 * Body { notes: string <= 2000 | null,
 *        manualLines: [{ lineId: uuid, description: 1-200, quantity: > 0 and <= 100000,
 *                        unitAmount: -999999999.99 to 999999999.99 }] }        (0-50 lines, unique lineId)
 *   Full replace of manualLines and notes (a missing / null / blank notes clears them). Amounts and totals are
 *   computed here; amount, calculatedLines and every other field sent are ignored (calculated lines are never
 *   edited by hand: only POST /invoices/{invoiceId}/recalculate rebuilds them).
 * 200 Invoice             manualLines in the order sent, each amount = round2(quantity x unitAmount);
 *                         subtotal / taxAmount / total recomputed with the stored calculated lines and taxRate
 * 400 VALIDATION_FAILED   bad field (validators/invoices.updateBody), or a manual lineId that is the lineId of
 *                         one of the invoice's calculated lines (manualLines[i].lineId)
 * 404 INVOICE_NOT_FOUND   unknown id, an id that is not a UUID (checked before the body), or deleted meanwhile
 * 409 INVOICE_NOT_DRAFT   the invoice is ISSUED or CANCELLED (also when that happens while this request runs)
 *
 * One UpdateItem conditional on status = DRAFT and the updatedAt that was read (utils/draft.changeDraft), so a
 * concurrent issue, cancel, delete, edit or recalculation is never overwritten; a concurrent edit is retried.
 */
module.exports.handler = handler.wrap(async ({ params, body }) => {
    const id = pathInvoiceId(params);
    const input = updateBody(body);

    const updated = await changeDraft(id, (stored) => {
        const calculatedLines = stored.calculatedLines || [];
        const calculatedIds = new Set(calculatedLines.map((line) => line.lineId));
        const clashes = [];
        input.manualLines.forEach((line, i) => {
            if (calculatedIds.has(line.lineId)) {
                clashes.push({ field: `manualLines[${i}].lineId`, message: 'is the id of a calculated line' });
            }
        });
        if (clashes.length > 0) throw validationFailed(clashes);

        const manualLines = input.manualLines.map((line) => ({
            lineId: line.lineId,
            description: line.description,
            quantity: line.quantity,
            unitAmount: line.unitAmount,
            amount: manualLineAmount(line),
        }));
        return {
            manualLines,
            notes: input.notes, // null = REMOVE
            ...totals({ calculatedLines, manualLines, taxRate: stored.taxRate }),
        };
    });

    return http.ok(await invoiceDetails(updated));
});
