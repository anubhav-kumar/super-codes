'use strict';

/**
 * Request rules for invoices.
 * generateBody: the body of POST /invoices (F-32).
 * generateMonthBody: the body of POST /invoices/generate-month (F-33).
 * listQuery: the query string of GET /invoices (F-34).
 * pathInvoiceId: the {invoiceId} path parameter of the routes on one invoice (F-35 onwards).
 */

const { validate, pageParams, uuid, month, enumOf } = require('common/validate');
const { decodeToken } = require('common/database');
const { isAppError, validationFailed, notFound } = require('common/errors');
const { isUuid } = require('common/ids');
const { STATUS } = require('../models/invoice');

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

module.exports = { generateBody, generateMonthBody, listQuery, invoiceNotFound, pathInvoiceId };
