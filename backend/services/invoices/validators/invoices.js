'use strict';

/**
 * Request rules for invoices.
 * generateBody: the body of POST /invoices (F-32).
 * generateMonthBody: the body of POST /invoices/generate-month (F-33).
 * listQuery: the query string of GET /invoices (F-34).
 * pathInvoiceId: the {invoiceId} path parameter of the routes on one invoice (F-35 onwards).
 * updateBody: the body of PUT /invoices/{invoiceId} (F-36).
 * issueBody: the body of POST /invoices/{invoiceId}/issue (F-37).
 * cancelBody: the body of POST /invoices/{invoiceId}/cancel (F-38).
 */

const { validate, pageParams, uuid, month, date, enumOf, string, decimal, array, object } = require('common/validate');
const { decodeToken } = require('common/database');
const { isAppError, validationFailed, notFound, conflict } = require('common/errors');
const { isUuid } = require('common/ids');
const { todayUtc } = require('common/dates');
const { STATUS, MAX_MANUAL_LINES } = require('../models/invoice');
const { manualLineAmount } = require('../utils/billing');

const MONEY_MAX = 999999999.99;

/** { id (lowercase), clientId (lowercase), billingMonth } or 400 VALIDATION_FAILED. Other fields are ignored. */
function generateBody(body) {
    return validate(body, { id: uuid(), clientId: uuid(), billingMonth: month() });
}

/** { billingMonth } or 400 VALIDATION_FAILED. Other fields are ignored. */
function generateMonthBody(body) {
    return validate(body, { billingMonth: month() });
}

const LIST_STATUSES = [STATUS.DRAFT, STATUS.ISSUED, STATUS.CANCELLED, 'ALL'];

/** Problems of a VALIDATION_FAILED thrown by fn, or [] when fn succeeds. Other errors are rethrown. */
function problemsOf(fn) {
    try {
        fn();
        return [];
    } catch (err) {
        if (isAppError(err) && err.code === 'VALIDATION_FAILED') return err.details;
        throw err;
    }
}

/** A byClient key { billingMonth, clientId, id } of this clientId. */
function isClientKey(key, clientId) {
    const names = Object.keys(key).sort().join(',');
    return (
        names === 'billingMonth,clientId,id' &&
        key.clientId === clientId &&
        typeof key.id === 'string' &&
        typeof key.billingMonth === 'string'
    );
}

/**
 * GET /invoices query: month (YYYY-MM), clientId (uuid), status (DRAFT | ISSUED | CANCELLED | ALL, default ALL),
 * limit (1-100, default 50), nextToken. At least one of month and clientId is required.
 * limit and nextToken are used only without month (the month list is unpaged). limit is still checked when sent;
 * a nextToken sent with month is ignored.
 * Returns { month | null, clientId (lowercase) | null, status, limit, nextToken | null } or throws one
 * VALIDATION_FAILED listing every bad parameter. A nextToken must decode to a byClient key of the same clientId,
 * so a token from another list is a 400, not a DynamoDB error.
 */
function listQuery(query) {
    const q = query || {};
    let input = { month: null, clientId: null, status: null };
    let page = { limit: 50, nextToken: null };
    const problems = [
        ...problemsOf(() => {
            input = validate(q, {
                month: month({ optional: true }),
                clientId: uuid({ optional: true }),
                status: enumOf(LIST_STATUSES, { optional: true }),
            });
        }),
        ...problemsOf(() => {
            page = pageParams(q, { defaultLimit: 50, maxLimit: 100 });
        }),
    ];
    const bad = (field) => problems.some((p) => p.field === field);

    if (!bad('month') && !bad('clientId') && !input.month && !input.clientId) {
        problems.push({ field: 'month', message: 'month or clientId is required' });
    }
    // Paged list (no month): a malformed token is always reported; its key is checked when clientId is valid.
    if (!input.month && !bad('month')) {
        problems.push(
            ...problemsOf(() => {
                const key = decodeToken(q.nextToken);
                if (key !== undefined && input.clientId && !isClientKey(key, input.clientId)) {
                    throw validationFailed([{ field: 'nextToken', message: 'is not valid' }]);
                }
            })
        );
    }
    if (problems.length > 0) throw validationFailed(problems);

    return {
        month: input.month,
        clientId: input.clientId,
        status: input.status || 'ALL',
        limit: page.limit,
        nextToken: input.month ? null : page.nextToken,
    };
}

const invoiceNotFound = () => notFound('INVOICE_NOT_FOUND', 'Invoice not found');

/**
 * The lowercase {invoiceId} path parameter. A value that is not a UUID (including a guard item id such as
 * SLOT#... or NUMBER#...) is 404 INVOICE_NOT_FOUND, as for clients (plan section 1.2).
 */
function pathInvoiceId(params) {
    const value = params && params.invoiceId;
    if (!isUuid(value)) throw invoiceNotFound();
    return value.toLowerCase();
}

/** 409 for a change to an ISSUED or CANCELLED invoice (F-36, F-37; F-38 delete passes its own message). */
const invoiceNotDraft = (message = 'This invoice is no longer a draft') => conflict('INVOICE_NOT_DRAFT', message);

const manualLine = object({
    lineId: uuid(),
    description: string({ max: 200 }),
    quantity: decimal({ min: 0, exclusiveMin: true, max: 100000, places: 2 }),
    unitAmount: decimal({ min: -MONEY_MAX, max: MONEY_MAX, places: 2 }),
});

/**
 * PUT /invoices/{invoiceId} body (F-36): full replace of manualLines and notes.
 *   notes        string, at most 2000 characters; missing, null or blank = no notes (cleared)
 *   manualLines  required list of 0-50 lines with unique lineIds:
 *                { lineId: uuid, description: 1-200, quantity: > 0 and <= 100000 (2 decimals),
 *                  unitAmount: -999999999.99 to 999999999.99 (2 decimals, negative = discount) }
 *                and round2(quantity x unitAmount) within -999999999.99 to 999999999.99 (the money range).
 * Other fields (amounts, totals, calculatedLines, status ...) are ignored.
 * -> { notes | null, manualLines: [{ lineId (lowercase), description, quantity, unitAmount }] }
 *    or 400 VALIDATION_FAILED listing every bad field.
 */
function updateBody(body) {
    const input = validate(body, {
        notes: string({ max: 2000, optional: true }),
        manualLines: array(manualLine, { max: MAX_MANUAL_LINES, unique: (line) => line && line.lineId }),
    });
    const problems = [];
    input.manualLines.forEach((line, i) => {
        if (Math.abs(manualLineAmount(line)) > MONEY_MAX) {
            problems.push({
                field: `manualLines[${i}]`,
                message: `amount (quantity x unitAmount) must be between -${MONEY_MAX} and ${MONEY_MAX}`,
            });
        }
    });
    if (problems.length > 0) throw validationFailed(problems);
    return input;
}

/**
 * POST /invoices/{invoiceId}/issue body (F-37): { issueDate: 'YYYY-MM-DD' (a real date) }.
 * A missing, null or blank issueDate is the server's today (UTC); the frontend sends its own default (today).
 * -> { issueDate } or 400 VALIDATION_FAILED.
 */
function issueBody(body) {
    const input = validate(body, { issueDate: date({ optional: true }) });
    return { issueDate: input.issueDate || todayUtc() };
}

/** 409 for an issue of an invoice without calculated and manual lines (F-37). */
const invoiceEmpty = () => conflict('INVOICE_EMPTY', 'This invoice has no lines to issue');

/** 409 for an issue before the agency profile was saved (F-37). */
const agencyProfileMissing = () =>
    conflict('AGENCY_PROFILE_MISSING', 'Save the agency profile before issuing invoices');

/** 409 when the agency's next invoice number was already issued (F-37), e.g. after it was set back in F-06. */
const invoiceNumberTaken = (invoiceNumber) =>
    conflict(
        'INVOICE_NUMBER_TAKEN',
        `Invoice number ${invoiceNumber} is already used. Raise the next invoice number in the agency profile`
    );

/** Longest cancel reason (API contract: 1-500 characters after trim). */
const MAX_CANCEL_REASON = 500;

/**
 * POST /invoices/{invoiceId}/cancel body (F-38): { reason: string, 1-500 characters after trim } (required).
 * -> { reason } (trimmed) or 400 VALIDATION_FAILED. Other fields are ignored.
 */
function cancelBody(body) {
    return validate(body, { reason: string({ max: MAX_CANCEL_REASON }) });
}

/** 409 for a cancel of an invoice that is not ISSUED (F-38): a DRAFT (delete it instead) or already CANCELLED. */
function invoiceNotIssued(status) {
    return conflict(
        'INVOICE_NOT_ISSUED',
        status === STATUS.CANCELLED
            ? 'This invoice is already cancelled'
            : 'Only an issued invoice can be cancelled. Delete a draft instead'
    );
}

module.exports = {
    generateBody,
    generateMonthBody,
    listQuery,
    invoiceNotFound,
    invoiceNotDraft,
    pathInvoiceId,
    updateBody,
    issueBody,
    invoiceEmpty,
    agencyProfileMissing,
    invoiceNumberTaken,
    cancelBody,
    invoiceNotIssued,
};
