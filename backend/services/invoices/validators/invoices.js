'use strict';

/**
 * Request rules for invoices.
 * generateBody: the body of POST /invoices (F-32).
 */

const { validate, uuid, month } = require('common/validate');

/** { id (lowercase), clientId (lowercase), billingMonth } or 400 VALIDATION_FAILED. Other fields are ignored. */
function generateBody(body) {
    return validate(body, { id: uuid(), clientId: uuid(), billingMonth: month() });
}

module.exports = { generateBody };
