'use strict';

/**
 * Request rules shared by the clients handlers.
 * clientFields: the editable fields, used by POST /clients (F-13) and PUT /clients/{clientId} (F-16).
 * newClient: clientFields plus the client-generated id (F-13).
 * listQuery: the query string of GET /clients (F-14).
 */

const { validate, pageParams, enumOf, string, email, uuid, country, currency, integer, decimal } = require('common/validate');
const { decodeToken } = require('common/database');
const { isAppError, validationFailed } = require('common/errors');
const { LIST_PK, STATUS } = require('../models/client');

const clientFields = {
    companyName: string({ max: 200 }),
    country: country(),
    billingAddress: string({ max: 500 }),
    contactName: string({ max: 100, optional: true }),
    contactEmail: email({ optional: true }),
    contactPhone: string({ max: 30, optional: true }),
    taxRegistrationNumber: string({ max: 50, optional: true }),
    billingCurrency: currency(),
    taxLabel: string({ max: 20 }),
    taxRate: decimal({ min: 0, max: 100, places: 2 }),
    paymentTermsDays: integer({ min: 0, max: 365 }),
    notes: string({ max: 2000, optional: true }),
};

const newClient = {
    id: uuid(),
    ...clientFields,
};

const LIST_STATUSES = [STATUS.ACTIVE, STATUS.ARCHIVED, 'ALL'];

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

/**
 * GET /clients query: status (ACTIVE | ARCHIVED | ALL, default ACTIVE), limit (1-500, default 100), nextToken.
 * Returns { status, limit, nextToken } or throws one VALIDATION_FAILED listing every bad parameter.
 * A nextToken must decode to a byName key ({ id, listPk: 'CLIENT', nameSort }), so a token from
 * another list is a 400, not a DynamoDB error.
 */
function listQuery(query) {
    let status;
    let page;
    const problems = [
        ...problemsOf(() => {
            status = validate(query, { status: enumOf(LIST_STATUSES, { optional: true }) }).status || STATUS.ACTIVE;
        }),
        ...problemsOf(() => {
            page = pageParams(query);
        }),
        ...problemsOf(() => {
            const key = decodeToken(query.nextToken);
            if (key !== undefined && !isByNameKey(key)) {
                throw validationFailed([{ field: 'nextToken', message: 'is not valid' }]);
            }
        }),
    ];
    if (problems.length > 0) throw validationFailed(problems);
    return { status, limit: page.limit, nextToken: page.nextToken };
}

function isByNameKey(key) {
    const names = Object.keys(key).sort();
    return (
        names.join(',') === 'id,listPk,nameSort' &&
        key.listPk === LIST_PK &&
        typeof key.id === 'string' &&
        typeof key.nameSort === 'string'
    );
}

module.exports = { clientFields, newClient, listQuery };
