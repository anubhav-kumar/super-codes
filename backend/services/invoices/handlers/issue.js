'use strict';

const { handler, http, logger, dates } = require('common');
const { transactWrite } = require('common/database');
const { validationFailed } = require('common/errors');
const { INVOICE, STATUS, invoicesTable, numberGuardItem, issueSnapshots } = require('../models/invoice');
const { invoiceDetails } = require('../utils/details');
const { nextUpdatedAt } = require('../utils/draft');
const { getInvoice, getClient, getAgencyProfile, agencyNextNumberUpdate } = require('../utils/store');
const {
    pathInvoiceId,
    issueBody,
    invoiceNotFound,
    invoiceNotDraft,
    invoiceEmpty,
    agencyProfileMissing,
    invoiceNumberTaken,
} = require('../validators/invoices');

/** Attempts in a row that may lose a race (counter raised or invoice edited meanwhile) before giving up (500). */
const MAX_ATTEMPTS = 5;
// Positions of the items in the issue transaction (CancellationReasons come back in this order).
const AGENCY_ITEM = 0;
const NUMBER_GUARD_ITEM = 1;
const INVOICE_ITEM = 2;
const CONDITION_FAILED = 'ConditionalCheckFailed';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The profile was saved (legalName set, F-06), with the invoice prefix and next number it always stores then. */
function isSaved(agency) {
    return Boolean(
        agency &&
            agency.legalName &&
            typeof agency.invoicePrefix === 'string' &&
            Number.isInteger(agency.nextInvoiceNumber) &&
            agency.nextInvoiceNumber >= 1
    );
}

/** TransactWriteItems Update of the invoice: DRAFT -> ISSUED, only if it is still the DRAFT that was read. */
function invoiceIssueUpdate(stored, set) {
    const names = { '#entityType': 'entityType', '#status': 'status', '#updatedAt': 'updatedAt' };
    const values = { ':invoice': INVOICE, ':draft': STATUS.DRAFT, ':readUpdatedAt': stored.updatedAt };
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
            ConditionExpression: '#entityType = :invoice AND #status = :draft AND #updatedAt = :readUpdatedAt',
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
        },
    };
}

/**
 * POST /invoices/{invoiceId}/issue
 * Body { issueDate: 'YYYY-MM-DD' }   (missing / null / blank = the server's today, UTC; the frontend sends today)
 * 200 Invoice                  status ISSUED; invoiceNumber = agency invoicePrefix + nextInvoiceNumber (no padding,
 *                              e.g. INV-1042); issueDate; dueDate = issueDate + client paymentTermsDays; issuedAt;
 *                              agency and client blocks = copies taken now (agencySnapshot / clientSnapshot, incl.
 *                              logoKey and brandColor); clientName = the client's current companyName.
 *                              Lines, currency, tax and totals are NOT recalculated.
 * 400 VALIDATION_FAILED        issueDate not a real date, or its due date would be past 9999-12-31
 * 404 INVOICE_NOT_FOUND        unknown id, not a UUID (checked before the body), or a deleted draft
 * 409 INVOICE_NOT_DRAFT        already ISSUED (e.g. a retry after success) or CANCELLED: reload the invoice
 * 409 INVOICE_EMPTY            no calculated and no manual lines
 * 409 AGENCY_PROFILE_MISSING   "Save the agency profile before issuing invoices"
 * 409 INVOICE_NUMBER_TAKEN     the agency's next number was already issued: raise it in the agency profile
 *
 * Race-free numbering: one TransactWriteItems of
 *   1. agency PROFILE  SET nextInvoiceNumber = n + 1   if nextInvoiceNumber = n (the value read)
 *   2. invoices        Put NUMBER#<prefix><n> guard     if attribute_not_exists(id) (kept forever)
 *   3. invoices        Update the invoice to ISSUED     if entityType = INVOICE, status = DRAFT, updatedAt = as read
 * Cancelled by 3 -> read again (404 / 409 INVOICE_NOT_DRAFT, or a concurrent edit: check and issue again);
 * by 1 (another issue took n) -> read again and retry with the new number; by 2 alone -> 409 INVOICE_NUMBER_TAKEN.
 */
module.exports.handler = handler.wrap(async ({ params, body }) => {
    const id = pathInvoiceId(params);
    const { issueDate } = issueBody(body);

    for (let attempt = 1; ; attempt += 1) {
        // Read (again after a lost race), so an issue, cancel or delete meanwhile is reported as 409 / 404.
        const stored = await getInvoice(id);
        if (!stored) throw invoiceNotFound();
        if (stored.status !== STATUS.DRAFT) throw invoiceNotDraft();
        if ((stored.calculatedLines || []).length + (stored.manualLines || []).length === 0) throw invoiceEmpty();

        const [agency, client] = await Promise.all([
            getAgencyProfile({ consistent: true }),
            getClient(stored.clientId),
        ]);
        if (!isSaved(agency)) throw agencyProfileMissing();
        // Clients are archived, never deleted (P-04), so this cannot happen with valid data.
        if (!client) throw new Error(`issue: client ${stored.clientId} of invoice ${id} not found`);
        if (attempt > MAX_ATTEMPTS) {
            throw new Error(`issue: invoice ${id} lost ${MAX_ATTEMPTS} races in a row`);
        }

        const n = agency.nextInvoiceNumber;
        const invoiceNumber = `${agency.invoicePrefix}${n}`;
        const paymentTermsDays = Number.isInteger(client.paymentTermsDays)
            ? client.paymentTermsDays
            : Number(agency.defaultPaymentTermsDays) || 0;
        const dueDate = dates.addDays(issueDate, paymentTermsDays);
        if (!dates.isValidDate(dueDate)) {
            throw validationFailed([{ field: 'issueDate', message: 'is too far in the future' }]);
        }
        const now = nextUpdatedAt(stored.updatedAt);
        const set = {
            status: STATUS.ISSUED,
            invoiceNumber,
            issueDate,
            dueDate,
            issuedAt: now,
            clientName: client.companyName,
            ...issueSnapshots(agency, client),
            updatedAt: now,
        };

        try {
            await transactWrite([
                agencyNextNumberUpdate(n, now),
                {
                    Put: {
                        TableName: invoicesTable(),
                        Item: numberGuardItem(invoiceNumber, id, now),
                        ConditionExpression: 'attribute_not_exists(id)',
                    },
                },
                invoiceIssueUpdate(stored, set),
            ]);
            return http.ok(await invoiceDetails({ ...stored, ...set }));
        } catch (err) {
            if (!Array.isArray(err.reasons)) throw err;
            const reasons = err.reasons;
            if (reasons[INVOICE_ITEM] === CONDITION_FAILED) continue; // re-read: 404, 409 or a concurrent edit
            if (reasons[AGENCY_ITEM] === CONDITION_FAILED || reasons.includes('TransactionConflict')) {
                // Another issue raised the counter meanwhile (or wrote at the same moment): retry with a fresh read.
                await sleep(20 * attempt + Math.floor(Math.random() * 50));
                continue;
            }
            if (reasons[NUMBER_GUARD_ITEM] === CONDITION_FAILED) {
                logger.warn('issue: next invoice number already used', { invoiceId: id, invoiceNumber });
                throw invoiceNumberTaken(invoiceNumber);
            }
            throw err;
        }
    }
});
