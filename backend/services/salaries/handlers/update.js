'use strict';

const { handler, http, ids } = require('common');
const { validate } = require('common/validate');
const { doc, commands, transactWrite, isConditionalCheckFailed } = require('common/database');
const {
    salariesTable,
    effectiveGuardId,
    effectiveGuardItem,
    editableAttributes,
    salaryUpdate,
    toSalary,
} = require('../models/salary');
const { getItem, requireSalary, pathSalaryId, salaryNotFound, effectiveDateTaken } = require('../utils/store');
const { salaryFields } = require('../validators/salary');

// Salaries are personal data: never cached by browsers or proxies.
const NO_STORE = { 'Cache-Control': 'no-store' };

// A concurrent edit or delete of the same entry makes a write fail its condition; read again and retry.
const MAX_ATTEMPTS = 3;

// Transaction item order when effectiveFrom changes (reasons come back in this order).
const NEW_GUARD = 1;

/**
 * PUT /salaries/{salaryId}
 * Body { amount, currency, effectiveFrom, note? }: same rules as POST /salaries (validators/salary.js
 * salaryFields). Full replace of the editable fields: an omitted note is cleared. employeeId, createdAt unchanged;
 * any id or employeeId in the body is ignored.
 * 200 Salary
 * 400 VALIDATION_FAILED
 * 404 SALARY_NOT_FOUND        unknown id, an id that is not a UUID, or the id of a guard item
 * 409 EFFECTIVE_DATE_TAKEN    another entry of this employee already has the new effectiveFrom
 *
 * Same effectiveFrom: one UpdateItem. New effectiveFrom: one transaction that deletes the old EFFECTIVE# guard,
 * puts the new one only if absent, and updates the entry, so the guard always moves with the date. Both writes
 * require the effectiveFrom read before the edit, so a concurrent edit is retried, never half-applied.
 * Nothing here logs the body: it holds personal data.
 */
module.exports.handler = handler.wrap(async ({ body, params }) => {
    const id = pathSalaryId(params);
    if (!id) throw salaryNotFound();
    const input = validate(body, salaryFields);
    const TableName = salariesTable();

    for (let attempt = 1; ; attempt += 1) {
        const stored = await requireSalary(id);
        const now = ids.nowIso();
        const update = salaryUpdate(id, input, stored.effectiveFrom, now);

        try {
            if (stored.effectiveFrom === input.effectiveFrom) {
                const { Attributes } = await doc.send(new commands.UpdateCommand({ ...update, ReturnValues: 'ALL_NEW' }));
                return http.ok(toSalary(Attributes), NO_STORE);
            }

            const newGuardId = effectiveGuardId(stored.employeeId, input.effectiveFrom);
            if (await getItem(newGuardId)) throw effectiveDateTaken();

            await transactWrite([
                {
                    Delete: {
                        TableName,
                        Key: { id: effectiveGuardId(stored.employeeId, stored.effectiveFrom) },
                        ConditionExpression: 'attribute_not_exists(id) OR salaryId = :salaryId',
                        ExpressionAttributeValues: { ':salaryId': id },
                    },
                },
                {
                    Put: {
                        TableName,
                        Item: effectiveGuardItem(stored.employeeId, input.effectiveFrom, id),
                        ConditionExpression: 'attribute_not_exists(id)',
                    },
                },
                { Update: update },
            ]);
            return http.ok(toSalary({ ...stored, ...editableAttributes(input), updatedAt: now }), NO_STORE);
        } catch (err) {
            if (!isConditionalCheckFailed(err)) throw err;
            if (Array.isArray(err.reasons) && err.reasons[NEW_GUARD] === 'ConditionalCheckFailed') throw effectiveDateTaken();
            if (attempt >= MAX_ATTEMPTS) throw err;
        }
    }
});
