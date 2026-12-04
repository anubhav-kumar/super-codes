'use strict';

/**
 * Request rules shared by the contracts handlers.
 * contractFields: the editable fields, for POST /contracts (F-21) and PUT /contracts/{contractId} (F-24).
 * newContract: contractFields plus the client-generated id and the clientId (F-21).
 * validateContract(body, schema): validate() plus the cross-field rule endDate >= startDate, reported
 * in the same VALIDATION_FAILED as every other failing field.
 */

const { validate, string, uuid, date, enumOf, array } = require('common/validate');
const { WEEKDAYS, isValidDate } = require('common/dates');
const { isAppError, validationFailed } = require('common/errors');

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

/** validate(body, schema), also rejecting an endDate before startDate. Lists every failing field at once. */
function validateContract(body, schema) {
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

module.exports = { contractFields, newContract, validateContract };
