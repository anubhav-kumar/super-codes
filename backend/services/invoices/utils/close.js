'use strict';

/**
 * Ends an invoice's hold on its client and month (F-38): cancel an ISSUED invoice or delete a DRAFT.
 *
 * One TransactWriteItems of
 *   0. the invoice write (Update to CANCELLED, or Delete), conditional on
 *        entityType = INVOICE AND status = <expected> AND updatedAt = <as read>
 *      so a concurrent issue, edit, recalculation, cancel or delete is never overwritten (as F-36 / F-37);
 *   1. Delete SLOT#<clientId>#<month>, conditional on it being absent or still pointing to this invoice,
 *      so POST /invoices (F-32) and POST /invoices/generate-month (F-33) can create a new draft afterwards.
 * The NUMBER# guard and the agency's nextInvoiceNumber are never touched: numbers are never reused.
 *
 * On cancellation:
 *   item 0 failed          -> read again: gone = 404, wrong status = the caller's 409, otherwise (a concurrent
 *                             edit moved updatedAt) try again with the new state
 *   TransactionConflict    -> short random backoff, read again, try again
 *   item 1 failed alone    -> the slot points to another invoice (not possible with valid data): logged, and the
 *                             write is retried without touching that slot
 * At most MAX_ATTEMPTS attempts in a row; then a plain error (500, the client can retry).
 */

const { logger } = require('common');
const { transactWrite } = require('common/database');
const { INVOICE, invoicesTable } = require('../models/invoice');
const { invoiceNotFound } = require('../validators/invoices');
const { getInvoice, slotRelease } = require('./store');

const MAX_ATTEMPTS = 5;
const INVOICE_ITEM = 0;
const SLOT_ITEM = 1;
const CONDITION_FAILED = 'ConditionalCheckFailed';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Condition parts shared by both invoice writes: still the invoice, with this status, as read. */
function asReadCondition(stored, expectedStatus) {
    return {
        ConditionExpression: '#entityType = :invoice AND #status = :expected AND #updatedAt = :readUpdatedAt',
        names: { '#entityType': 'entityType', '#status': 'status', '#updatedAt': 'updatedAt' },
        values: { ':invoice': INVOICE, ':expected': expectedStatus, ':readUpdatedAt': stored.updatedAt },
    };
}

/** TransactWriteItems Delete of a DRAFT invoice, only if it is still the DRAFT that was read. */
function invoiceDelete(stored, expectedStatus) {
    const { ConditionExpression, names, values } = asReadCondition(stored, expectedStatus);
    return {
        Delete: {
            TableName: invoicesTable(),
            Key: { id: stored.id },
            ConditionExpression,
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
        },
    };
}

/** TransactWriteItems Update of an invoice (SET each attribute of `set`), only if it is still as read. */
function invoiceUpdate(stored, expectedStatus, set) {
    const { ConditionExpression, names, values } = asReadCondition(stored, expectedStatus);
    const parts = [];
    for (const [attr, value] of Object.entries(set)) {
        names[`#${attr}`] = attr;
        values[`:${attr}`] = value;
        parts.push(`#${attr} = :${attr}`);
    }
    return {
        Update: {
            TableName: invoicesTable(),
            Key: { id: stored.id },
            UpdateExpression: `SET ${parts.join(', ')}`,
            ConditionExpression,
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
        },
    };
}

/**
 * closeInvoice(id, { check, write })
 *   check(stored)  throws the caller's 409 when the invoice may not be closed (wrong status)
 *   write(stored)  -> { item: the TransactWriteItems invoice item, result: what to return on success }
 * -> result. Throws 404 INVOICE_NOT_FOUND, the check's 409, or a plain error after MAX_ATTEMPTS lost races.
 */
async function closeInvoice(id, { check, write }) {
    let releaseSlot = true;
    for (let attempt = 1; ; attempt += 1) {
        // Read (again after a lost race), so a concurrent issue, cancel or delete is reported as 404 / 409.
        const stored = await getInvoice(id);
        if (!stored) throw invoiceNotFound();
        check(stored);
        if (attempt > MAX_ATTEMPTS) {
            throw new Error(`closeInvoice: invoice ${id} lost ${MAX_ATTEMPTS} races in a row`);
        }

        const { item, result } = write(stored);
        const items = releaseSlot ? [item, slotRelease(stored)] : [item];
        try {
            await transactWrite(items);
            return result;
        } catch (err) {
            if (!Array.isArray(err.reasons)) throw err;
            const reasons = err.reasons;
            if (reasons[INVOICE_ITEM] === CONDITION_FAILED) continue; // re-read: 404, 409 or a concurrent edit
            if (reasons.includes('TransactionConflict')) {
                await sleep(20 * attempt + Math.floor(Math.random() * 50));
                continue;
            }
            if (releaseSlot && reasons[SLOT_ITEM] === CONDITION_FAILED) {
                logger.error('closeInvoice: slot guard points to another invoice; left in place', {
                    invoiceId: id,
                    clientId: stored.clientId,
                    billingMonth: stored.billingMonth,
                });
                releaseSlot = false;
                continue;
            }
            throw err;
        }
    }
}

module.exports = { closeInvoice, invoiceDelete, invoiceUpdate };
