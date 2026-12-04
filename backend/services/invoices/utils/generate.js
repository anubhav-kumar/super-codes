'use strict';

/**
 * Creates the DRAFT invoice of a client for a month, or finds the non-cancelled invoice that already exists.
 * Used by F-32 (POST /invoices) and later by F-33 (POST /invoices/generate-month, with server-generated ids).
 */

const { errors, ids, logger } = require('common');
const { transactWrite } = require('common/database');
const { MAX_CALCULATED_LINES, invoicesTable, newDraftItem, slotItem } = require('../models/invoice');
const { totals } = require('./billing');
const { calculateClientMonth } = require('./calculate');
const { getInvoice, getSlotInvoiceId } = require('./store');

const MAX_ATTEMPTS = 3;
const CONDITION_FAILED = 'ConditionalCheckFailed';

/** The invoice the slot guard of this client and month points to, or null when there is no slot. */
async function existingForSlot(clientId, billingMonth) {
    const invoiceId = await getSlotInvoiceId(clientId, billingMonth);
    if (!invoiceId) return null;
    const item = await getInvoice(invoiceId);
    // Slot and invoice are written and removed together in transactions, so this cannot happen.
    if (!item) throw new Error(`slot of ${clientId} ${billingMonth} points to a missing invoice`);
    return item;
}

/**
 * generateDraft({ id, client, billingMonth })
 *   id            the new invoice's id (client-generated in F-32, server-generated in F-33)
 *   client        the client item (already read by the caller; archived clients are allowed)
 *   billingMonth  'YYYY-MM'
 * -> { created: true, item }   a new DRAFT was written
 *    { created: false, item }  a non-cancelled invoice already exists for the client and month (any id),
 *                              or an invoice with this id already exists (idempotent retry)
 * Throws 409 NO_ACTIVE_PLACEMENTS (nothing written) and 409 TOO_MANY_PLACEMENTS.
 *
 * Race-free: the slot guard SLOT#<clientId>#<month> and the invoice are written in one TransactWriteItems,
 * both with attribute_not_exists(id). If a concurrent request created the slot first, its invoice is returned.
 */
async function generateDraft({ id, client, billingMonth }) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        const existing = await existingForSlot(client.id, billingMonth);
        if (existing) return { created: false, item: existing };

        const calculation = await calculateClientMonth(client.id, billingMonth);
        if (calculation.placementCount === 0) {
            throw errors.conflict(
                'NO_ACTIVE_PLACEMENTS',
                `This client has no placements active in ${billingMonth}`
            );
        }
        if (calculation.calculatedLines.length > MAX_CALCULATED_LINES) {
            throw errors.conflict(
                'TOO_MANY_PLACEMENTS',
                `This client has more than ${MAX_CALCULATED_LINES} placements active in ${billingMonth}`
            );
        }

        const item = newDraftItem({
            id,
            client,
            billingMonth,
            calculation,
            totals: totals({ calculatedLines: calculation.calculatedLines, manualLines: [], taxRate: client.taxRate }),
            now: ids.nowIso(),
        });

        try {
            await transactWrite([
                {
                    Put: {
                        TableName: invoicesTable(),
                        Item: slotItem(item),
                        ConditionExpression: 'attribute_not_exists(id)',
                    },
                },
                {
                    Put: {
                        TableName: invoicesTable(),
                        Item: item,
                        ConditionExpression: 'attribute_not_exists(id)',
                    },
                },
            ]);
            return { created: true, item };
        } catch (err) {
            const reasons = err && Array.isArray(err.reasons) ? err.reasons : null;
            if (!reasons) throw err;

            if (reasons[0] === CONDITION_FAILED) {
                // Another request created an invoice for this client and month first: return it. If that slot is
                // already gone again (the draft was deleted meanwhile), try once more.
                const winner = await existingForSlot(client.id, billingMonth);
                if (winner) return { created: false, item: winner };
                logger.info('invoice slot released during generate, retrying', { attempt });
                continue;
            }
            if (reasons[1] === CONDITION_FAILED) {
                // An invoice with this id exists (a retry of a request that succeeded): return the stored item.
                const stored = await getInvoice(id);
                if (stored) return { created: false, item: stored };
            }
            if (reasons.includes('TransactionConflict')) {
                // A concurrent transaction touched the same items: read the slot again and retry.
                logger.info('invoice generate transaction conflict, retrying', { attempt });
                continue;
            }
            throw err;
        }
    }
    throw new Error(`generateDraft: no stable result after ${MAX_ATTEMPTS} attempts`);
}

module.exports = { generateDraft };
