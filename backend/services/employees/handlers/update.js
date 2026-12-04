'use strict';

const { handler, http, errors, ids } = require('common');
const { validate } = require('common/validate');
const { doc, commands, transactWrite, isConditionalCheckFailed } = require('common/database');
const { employeesTable, codeGuardId, codeGuardItem, employeeUpdate, toEmployee } = require('../models/employee');
const { getItem, pathEmployeeId, requireEmployee } = require('../utils/store');
const { employeeFields } = require('../validators/employee');

// Responses carry personal data (contact and bank details): never cached by browsers or proxies.
const NO_STORE = { 'Cache-Control': 'no-store' };

// A concurrent edit of the same employee's code makes a write fail its condition; read again and retry.
const MAX_ATTEMPTS = 3;

const codeTaken = () => errors.conflict('EMPLOYEE_CODE_TAKEN', 'This employee code is already used by another employee');

/** 409 when the CODE# guard for this code belongs to another employee. */
async function assertCodeFree(guardId, employeeId) {
    const guard = await getItem(guardId);
    if (guard && guard.employeeId !== employeeId) throw codeTaken();
}

/**
 * PUT /employees/{employeeId}
 * Body: the editable fields of POST /employees without id (full replace; omitted optional fields are cleared).
 * 200 Employee              status, createdAt unchanged
 * 400 VALIDATION_FAILED
 * 404 EMPLOYEE_NOT_FOUND    unknown id, an id that is not a UUID, or the id of a guard item
 * 409 EMPLOYEE_CODE_TAKEN   the new code (case-insensitive) belongs to another employee
 *
 * Same code (ignoring case): one UpdateItem. New code: one transaction that deletes the old CODE# guard,
 * puts the new one and updates the employee, so the guard always moves with the code. Both writes require
 * the stored code read before the edit, so a concurrent code change is retried, never half-applied.
 * nameSort is recomputed on every edit. Nothing here logs the body: it holds personal data.
 */
module.exports.handler = handler.wrap(async ({ body, params }) => {
    const id = pathEmployeeId(params);
    const input = validate(body, employeeFields);
    const TableName = employeesTable();
    const newGuardId = codeGuardId(input.employeeCode);
    const ownGuard = {
        ConditionExpression: 'attribute_not_exists(id) OR employeeId = :employeeId',
        ExpressionAttributeValues: { ':employeeId': id },
    };

    for (let attempt = 1; ; attempt += 1) {
        const stored = await requireEmployee(id);
        const oldGuardId = codeGuardId(stored.employeeCode);
        const update = employeeUpdate(id, input, stored.employeeCode, ids.nowIso());

        try {
            if (oldGuardId === newGuardId) {
                const { Attributes } = await doc.send(new commands.UpdateCommand({ ...update, ReturnValues: 'ALL_NEW' }));
                return http.ok(toEmployee(Attributes), NO_STORE);
            }

            await assertCodeFree(newGuardId, id);
            await transactWrite([
                { Delete: { TableName, Key: { id: oldGuardId }, ...ownGuard } },
                { Put: { TableName, Item: codeGuardItem(input.employeeCode, id), ...ownGuard } },
                { Update: update },
            ]);
            return http.ok(toEmployee(await requireEmployee(id)), NO_STORE);
        } catch (err) {
            if (!isConditionalCheckFailed(err)) throw err;
            if (Array.isArray(err.reasons) && err.reasons[1] === 'ConditionalCheckFailed') throw codeTaken();
            if (attempt >= MAX_ATTEMPTS) throw err;
        }
    }
});
