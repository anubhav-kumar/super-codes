'use strict';

/**
 * Request rules for invoices.
 * generateBody: the body of POST /invoices (F-32).
 * generateMonthBody: the body of POST /invoices/generate-month (F-33).
 */

const { validate, uuid, month } = require('common/validate');

/** { id (lowercase), clientId (lowercase), billingMonth } or 400 VALIDATION_FAILED. Other fields are ignored. */
function generateBody(body) {
    return validate(body, { id: uuid(), clientId: uuid(), billingMonth: month() });
}

/** { billingMonth } or 400 VALIDATION_FAILED. Other fields are ignored. */
function generateMonthBody(body) {
    return validate(body, { billingMonth: month() });
}

module.exports = { generateBody, generateMonthBody };
