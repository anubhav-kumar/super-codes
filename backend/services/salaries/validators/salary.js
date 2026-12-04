'use strict';

/**
 * Request rules for salary entries (API contract, P-05).
 * salaryFields is the editable field set, shared by POST /salaries (F-18) and PUT /salaries/{id} (F-20).
 * newSalary adds the client-generated id and the employeeId (which cannot change later) for POST /salaries.
 */

const { string, uuid, date, money, currency } = require('common/validate');

const salaryFields = {
    // Monthly gross, > 0 and <= 999999999.99, at most 2 decimals.
    amount: money({ min: 0, exclusiveMin: true }),
    currency: currency(),
    effectiveFrom: date(),
    note: string({ max: 200, optional: true }),
};

const newSalary = {
    id: uuid(),
    employeeId: uuid(),
    ...salaryFields,
};

module.exports = { salaryFields, newSalary };
