'use strict';

const { handler, http, errors, ids } = require('common');
const { validate } = require('common/validate');
const { transactWrite } = require('common/database');
const { employeesTable, codeGuardId, newEmployeeItem, codeGuardItem, toEmployee } = require('../models/employee');
const { getItem, getEmployee } = require('../utils/store');
const { newEmployee } = require('../validators/employee');

// Responses carry personal data (contact and bank details): never cached by browsers or proxies.
const NO_STORE = { 'Cache-Control': 'no-store' };

const codeTaken = () => errors.conflict('EMPLOYEE_CODE_TAKEN', 'This employee code is already used by another employee');

/**
 * POST /employees
 * Body { id, fullName, employeeCode, email?, phone?, countryOfWork, nationality?, jobTitle, joinDate,
 *        bank? { bankName?, accountName?, accountNumber? }, notes? }. Creates an ACTIVE employee.
 * 201 Employee
 * 200 Employee              an employee with this id already exists (idempotent retry; stored item, no comparison)
 * 400 VALIDATION_FAILED
 * 409 EMPLOYEE_CODE_TAKEN   the code (case-insensitive) belongs to another employee
 *
 * One transaction writes the CODE# guard and the employee, each only if absent, so two employees can
 * never share a code. Nothing here logs the body: it holds personal data.
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const input = validate(body, newEmployee);

    const stored = await getEmployee(input.id);
    if (stored) return http.ok(toEmployee(stored), NO_STORE);

    const employee = newEmployeeItem(input, ids.nowIso());
    const TableName = employeesTable();
    const ifAbsent = { ConditionExpression: 'attribute_not_exists(id)' };

    try {
        await transactWrite([
            { Put: { TableName, Item: codeGuardItem(employee.employeeCode, employee.id), ...ifAbsent } },
            { Put: { TableName, Item: employee, ...ifAbsent } },
        ]);
    } catch (err) {
        if (!Array.isArray(err.reasons)) throw err;
        // A parallel retry of the same request may have won: the id decides first, then the code.
        const winner = await getEmployee(employee.id);
        if (winner) return http.ok(toEmployee(winner), NO_STORE);
        if (err.reasons[0] === 'ConditionalCheckFailed' || (await getItem(codeGuardId(employee.employeeCode)))) {
            throw codeTaken();
        }
        throw err;
    }

    return http.created(toEmployee(employee), NO_STORE);
});
