'use strict';

const { handler, http, errors, ids } = require('common');
const { validate } = require('common/validate');
const { transactWrite } = require('common/database');
const { salariesTable, effectiveGuardId, newSalaryItem, effectiveGuardItem, toSalary } = require('../models/salary');
const { getItem, getSalary, requireEmployee } = require('../utils/store');
const { newSalary } = require('../validators/salary');

// Salaries are personal data: never cached by browsers or proxies.
const NO_STORE = { 'Cache-Control': 'no-store' };

const dateTaken = () =>
    errors.conflict('EFFECTIVE_DATE_TAKEN', 'This employee already has a salary entry with this effective-from date');

/**
 * POST /salaries
 * Body { id, employeeId, amount, currency, effectiveFrom, note? }. Records a monthly gross salary entry.
 * 201 Salary
 * 200 Salary                  a salary entry with this id already exists (idempotent retry; stored item, no comparison)
 * 400 VALIDATION_FAILED
 * 404 EMPLOYEE_NOT_FOUND
 * 409 EFFECTIVE_DATE_TAKEN    this employee already has an entry with this effectiveFrom
 *
 * One transaction writes the EFFECTIVE# guard and the salary, each only if absent, so two entries of one
 * employee can never share an effective-from date. Nothing here logs the body: it holds personal data.
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const input = validate(body, newSalary);

    const stored = await getSalary(input.id);
    if (stored) return http.ok(toSalary(stored), NO_STORE);

    await requireEmployee(input.employeeId);

    const salary = newSalaryItem(input, ids.nowIso());
    const TableName = salariesTable();
    const ifAbsent = { ConditionExpression: 'attribute_not_exists(id)' };

    try {
        await transactWrite([
            { Put: { TableName, Item: effectiveGuardItem(salary.employeeId, salary.effectiveFrom, salary.id), ...ifAbsent } },
            { Put: { TableName, Item: salary, ...ifAbsent } },
        ]);
    } catch (err) {
        if (!Array.isArray(err.reasons)) throw err;
        // A parallel retry of the same request may have won: the id decides first, then the date.
        const winner = await getSalary(salary.id);
        if (winner) return http.ok(toSalary(winner), NO_STORE);
        if (
            err.reasons[0] === 'ConditionalCheckFailed' ||
            (await getItem(effectiveGuardId(salary.employeeId, salary.effectiveFrom)))
        ) {
            throw dateTaken();
        }
        throw err;
    }

    return http.created(toSalary(salary), NO_STORE);
});
