'use strict';

/**
 * Request rules shared by the contracts handlers.
 * contractFields: the editable fields, for POST /contracts (F-21) and PUT /contracts/{contractId} (F-24).
 * newContract: contractFields plus the client-generated id and the clientId (F-21).
 * validateDateRange(body, schema) (alias validateContract): validate() plus the cross-field rule
 * endDate >= startDate, reported in the same VALIDATION_FAILED as every other failing field.
 * listQuery(query): the query string of GET /contracts (F-22).
 */

const { validate, pageParams, string, uuid, date, enumOf, array } = require('common/validate');
const { WEEKDAYS, isValidDate } = require('common/dates');
const { decodeToken } = require('common/database');
const { isAppError, validationFailed } = require('common/errors');
const { LIST_PK, STATUS } = require('../models/contract');

const contractFields = {
    reference: string({ max: 100 }),
    startDate: date(),
    endDate: date({ optional: true }),
    // 0 to 6 distinct weekday codes (at least one working day). Missing or null means the default SAT, SUN.
    weeklyOffDays: array(enumOf(WEEKDAYS), { max: 6, unique: true, optional: true }),
    notes: string({ max: 2000, optional: true }),
};

const newContract = {
    id: uuid(),
    clientId: uuid(),
    ...contractFields,
};

const trimmedDate = (value) => (typeof value === 'string' && isValidDate(value.trim()) ? value.trim() : null);

/**
 * validate(body, schema), also rejecting an endDate before startDate. Lists every failing field at once.
 * Used for contracts (F-21, F-24) and placements (F-25, validators/placements.js).
 */
function validateDateRange(body, schema) {
    let problems = [];
    let input;
    try {
        input = validate(body, schema);
    } catch (err) {
        if (!isAppError(err) || err.code !== 'VALIDATION_FAILED') throw err;
        problems = err.details;
    }

    const source = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
    const start = trimmedDate(source.startDate);
    const end = trimmedDate(source.endDate);
    if (start && end && end < start) problems.push({ field: 'endDate', message: 'must be on or after startDate' });

    if (problems.length > 0) throw validationFailed(problems);
    return input;
}

const LIST_STATUSES = [STATUS.ACTIVE, STATUS.ENDED, 'ALL'];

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
 * GET /contracts query: status (ACTIVE | ENDED | ALL, default ALL), clientId (optional uuid),
 * limit (1-100, default 50), nextToken.
 * Returns { status, clientId (lowercase or null), limit, nextToken } or throws one VALIDATION_FAILED
 * listing every bad parameter. A nextToken must decode to a key of the index this request reads
 * (byClient for the same clientId, else byAll), so a token from another list is a 400, not a DynamoDB error.
 */
function listQuery(query) {
    let input = { status: null, clientId: null };
    let page = { limit: 50, nextToken: null };
    const problems = [
        ...problemsOf(() => {
            input = validate(query, { status: enumOf(LIST_STATUSES, { optional: true }), clientId: uuid({ optional: true }) });
        }),
        ...problemsOf(() => {
            page = pageParams(query, { defaultLimit: 50, maxLimit: 100 });
        }),
    ];
    // A malformed token is always reported; its index is checked only when clientId itself is valid.
    const badClientId = problems.some((p) => p.field === 'clientId');
    problems.push(
        ...problemsOf(() => {
            const key = decodeToken(query && query.nextToken);
            if (key !== undefined && !badClientId && !isListKey(key, input.clientId)) {
                throw validationFailed([{ field: 'nextToken', message: 'is not valid' }]);
            }
        })
    );
    if (problems.length > 0) throw validationFailed(problems);
    return { status: input.status || 'ALL', clientId: input.clientId, limit: page.limit, nextToken: page.nextToken };
}

/** A byClient key { clientId, id, startDate } for this clientId, or a byAll key { id, listPk, startDate }. */
function isListKey(key, clientId) {
    const names = Object.keys(key).sort().join(',');
    if (typeof key.id !== 'string' || typeof key.startDate !== 'string') return false;
    if (clientId) return names === 'clientId,id,startDate' && key.clientId === clientId;
    return names === 'id,listPk,startDate' && key.listPk === LIST_PK;
}

const validateContract = validateDateRange;

module.exports = { contractFields, newContract, validateDateRange, validateContract, listQuery };
