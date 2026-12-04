'use strict';

/**
 * Changes to a DRAFT invoice (F-36: PUT /invoices/{invoiceId} and POST /invoices/{invoiceId}/recalculate).
 *
 * Optimistic concurrency: the invoice is read, the change is computed from that read, and the write is one
 * UpdateItem conditional on
 *   entityType = INVOICE      the invoice still exists (a concurrent draft delete, F-38, makes it fail)
 *   status = DRAFT            not issued or cancelled meanwhile (F-37, F-38)
 *   updatedAt = <as read>     no other edit or recalculation landed in between, so the totals written are always
 *                             computed from the calculated lines, manual lines and tax rate actually stored.
 * When the condition fails the invoice is read again: gone = 404, no longer a DRAFT = 409 INVOICE_NOT_DRAFT,
 * otherwise (a concurrent edit) the change is computed again from the new state, at most MAX_ATTEMPTS times.
 * updatedAt always moves forward (at least 1 ms past the stored value), so a version is never seen twice.
 */

const { ids } = require('common');
const { doc, commands, isConditionalCheckFailed } = require('common/database');
const { INVOICE, STATUS, invoicesTable } = require('../models/invoice');
const { invoiceNotFound, invoiceNotDraft } = require('../validators/invoices');
const { getInvoice } = require('./store');

const MAX_ATTEMPTS = 3;

/** now, or 1 ms after `previous` when the clock has not moved past it (two Lambdas, clock skew). */
function nextUpdatedAt(previous) {
    const now = ids.nowIso();
    if (!previous || now > previous) return now;
    return new Date(Date.parse(previous) + 1).toISOString();
}

/**
 * One conditional UpdateItem. set: { attr: value } (undefined / null values are REMOVEd instead).
 * -> the item as stored (ALL_NEW), or null when the condition failed.
 */
async function conditionalUpdate(stored, set) {
    const names = { '#entityType': 'entityType', '#status': 'status', '#updatedAt': 'updatedAt' };
    const values = { ':invoice': INVOICE, ':draft': STATUS.DRAFT, ':readUpdatedAt': stored.updatedAt };
    const setParts = [];
    const removeParts = [];
    for (const [attr, value] of Object.entries(set)) {
        names[`#${attr}`] = attr;
        if (value === undefined || value === null) {
            removeParts.push(`#${attr}`);
        } else {
            values[`:${attr}`] = value;
            setParts.push(`#${attr} = :${attr}`);
        }
    }
    let UpdateExpression = `SET ${setParts.join(', ')}`;
    if (removeParts.length > 0) UpdateExpression += ` REMOVE ${removeParts.join(', ')}`;

    try {
        const { Attributes } = await doc.send(
            new commands.UpdateCommand({
                TableName: invoicesTable(),
                Key: { id: stored.id },
                UpdateExpression,
                ConditionExpression: '#entityType = :invoice AND #status = :draft AND #updatedAt = :readUpdatedAt',
                ExpressionAttributeNames: names,
                ExpressionAttributeValues: values,
                ReturnValues: 'ALL_NEW',
            })
        );
        return Attributes;
    } catch (err) {
        if (isConditionalCheckFailed(err)) return null;
        throw err;
    }
}

/**
 * changeDraft(id, change)
 *   change(stored) -> { attr: value, ... }  (may be async; may throw, e.g. 400 or 409)
 *     the attributes to set on the DRAFT; null / undefined values are removed. updatedAt is added here.
 * -> the updated invoice item.
 * Throws 404 INVOICE_NOT_FOUND, 409 INVOICE_NOT_DRAFT, or a plain error (500) after MAX_ATTEMPTS
 * concurrent edits in a row.
 */
async function changeDraft(id, change) {
    for (let attempt = 1; ; attempt += 1) {
        // Read (again after a failed condition), so a delete, issue or cancel is reported as 404 / 409.
        const stored = await getInvoice(id);
        if (!stored) throw invoiceNotFound();
        if (stored.status !== STATUS.DRAFT) throw invoiceNotDraft();
        if (attempt > MAX_ATTEMPTS) {
            throw new Error(`changeDraft: invoice ${id} changed concurrently ${MAX_ATTEMPTS} times in a row`);
        }

        const set = await change(stored);
        const updated = await conditionalUpdate(stored, { ...set, updatedAt: nextUpdatedAt(stored.updatedAt) });
        if (updated) return updated;
    }
}

module.exports = { changeDraft, nextUpdatedAt };
