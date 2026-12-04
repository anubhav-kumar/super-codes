'use strict';

const { handler, http } = require('common');
const { transactWrite, isConditionalCheckFailed } = require('common/database');
const { SALARY, salariesTable, effectiveGuardId } = require('../models/salary');
const { getSalary, pathSalaryId } = require('../utils/store');

// Salaries are personal data: never cached by browsers or proxies.
const NO_STORE = { 'Cache-Control': 'no-store' };

// A concurrent edit of the same entry (new effectiveFrom) makes the delete fail its condition; read again and retry.
const MAX_ATTEMPTS = 3;

/**
 * DELETE /salaries/{salaryId}
 * 204    the entry is gone; also when it did not exist, the id is not a UUID, or it is the id of a guard item
 *
 * One transaction deletes the salary item (only while it is a salary with the effectiveFrom read just before)
 * and its EFFECTIVE# guard (only if absent or owned by this salary), so the date is freed together with the entry.
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const id = pathSalaryId(params);
    if (!id) return http.noContent(NO_STORE);
    const TableName = salariesTable();

    for (let attempt = 1; ; attempt += 1) {
        const stored = await getSalary(id);
        if (!stored) return http.noContent(NO_STORE);

        try {
            await transactWrite([
                {
                    Delete: {
                        TableName,
                        Key: { id },
                        ConditionExpression: '#entityType = :salary AND #effectiveFrom = :effectiveFrom',
                        ExpressionAttributeNames: { '#entityType': 'entityType', '#effectiveFrom': 'effectiveFrom' },
                        ExpressionAttributeValues: { ':salary': SALARY, ':effectiveFrom': stored.effectiveFrom },
                    },
                },
                {
                    Delete: {
                        TableName,
                        Key: { id: effectiveGuardId(stored.employeeId, stored.effectiveFrom) },
                        ConditionExpression: 'attribute_not_exists(id) OR salaryId = :salaryId',
                        ExpressionAttributeValues: { ':salaryId': id },
                    },
                },
            ]);
            return http.noContent(NO_STORE);
        } catch (err) {
            if (!isConditionalCheckFailed(err) || attempt >= MAX_ATTEMPTS) throw err;
        }
    }
});
