'use strict';

/**
 * Request rules for employees (API contract, P-03).
 * employeeFields is the editable field set, shared by POST /employees (F-08) and PUT /employees/{id} (F-11).
 * newEmployee adds the client-generated id for POST /employees.
 */

const { string, email, uuid, date, country, object } = require('common/validate');

const EMPLOYEE_CODE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

const employeeFields = {
    fullName: string({ max: 100 }),
    employeeCode: string({
        max: 30,
        pattern: EMPLOYEE_CODE,
        patternMessage: 'must start with a letter or digit and contain only letters, digits and . _ / -',
    }),
    email: email({ optional: true }),
    phone: string({ max: 30, optional: true }),
    countryOfWork: country(),
    nationality: country({ optional: true }),
    jobTitle: string({ max: 100 }),
    joinDate: date(),
    bank: object(
        {
            bankName: string({ max: 100, optional: true }),
            accountName: string({ max: 100, optional: true }),
            accountNumber: string({ max: 50, optional: true }),
        },
        { optional: true }
    ),
    notes: string({ max: 2000, optional: true }),
};

const newEmployee = {
    id: uuid(),
    ...employeeFields,
};

module.exports = { EMPLOYEE_CODE, employeeFields, newEmployee };
