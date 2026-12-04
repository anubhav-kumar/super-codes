'use strict';

/**
 * Items of the salaries table (backend plan section 3.6) and the public Salary shape.
 *
 *   Salary item:     { id, entityType: 'SALARY', employeeId, amount, currency, effectiveFrom, note?,
 *                      createdAt, updatedAt }
 *   Effective guard: { id: 'EFFECTIVE#<employeeId>#<effectiveFrom>', entityType: 'GUARD', salaryId }
 *
 * The guard makes (employeeId, effectiveFrom) unique. It never carries employeeId or effectiveFrom
 * attributes, so it never appears in the byEmployee GSI.
 * Optional attributes that are not set are absent from the item, never NULL; responses return null.
 */

const SALARY = 'SALARY';
const GUARD = 'GUARD';

function salariesTable() {
    return process.env.SALARIES_TABLE;
}

/** Guard key for one employee's effective-from date. */
function effectiveGuardId(employeeId, effectiveFrom) {
    return `EFFECTIVE#${employeeId}#${effectiveFrom}`;
}

const orUndefined = (value) => (value === null || value === undefined ? undefined : value);

/**
 * The editable attributes from validated input (validators/salary.js salaryFields).
 * Every editable key is present; an unset optional one is undefined, so a Put drops it and an
 * update (F-20) can REMOVE it.
 */
function editableAttributes(input) {
    return {
        amount: input.amount,
        currency: input.currency,
        effectiveFrom: input.effectiveFrom,
        note: orUndefined(input.note),
    };
}

/** New salary item from validated newSalary input. */
function newSalaryItem(input, now) {
    return {
        id: input.id,
        entityType: SALARY,
        employeeId: input.employeeId,
        ...editableAttributes(input),
        createdAt: now,
        updatedAt: now,
    };
}

/**
 * UpdateItem params that replace the editable attributes of salary `id` (F-20). Unset optional
 * attributes are REMOVEd. The condition requires a salary item whose effectiveFrom is still the one
 * read before the edit, so a concurrent edit or delete makes the write fail instead of being overwritten.
 */
function salaryUpdate(id, input, expectedEffectiveFrom, now) {
    const attributes = { ...editableAttributes(input), updatedAt: now };
    const names = { '#entityType': 'entityType' };
    const values = { ':salary': SALARY, ':expectedEffectiveFrom': expectedEffectiveFrom };
    const set = [];
    const remove = [];

    for (const [key, value] of Object.entries(attributes)) {
        names[`#${key}`] = key;
        if (value === undefined) {
            remove.push(`#${key}`);
        } else {
            values[`:${key}`] = value;
            set.push(`#${key} = :${key}`);
        }
    }

    return {
        TableName: salariesTable(),
        Key: { id },
        UpdateExpression: `SET ${set.join(', ')}${remove.length > 0 ? ` REMOVE ${remove.join(', ')}` : ''}`,
        ConditionExpression: '#entityType = :salary AND #effectiveFrom = :expectedEffectiveFrom',
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
    };
}

function effectiveGuardItem(employeeId, effectiveFrom, salaryId) {
    return { id: effectiveGuardId(employeeId, effectiveFrom), entityType: GUARD, salaryId };
}

const orNull = (value) => (value === undefined ? null : value);

/** Public Salary object. Every field present. */
function toSalary(item) {
    return {
        id: item.id,
        employeeId: item.employeeId,
        amount: item.amount,
        currency: item.currency,
        effectiveFrom: item.effectiveFrom,
        note: orNull(item.note),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
}

module.exports = {
    SALARY,
    GUARD,
    salariesTable,
    effectiveGuardId,
    editableAttributes,
    newSalaryItem,
    salaryUpdate,
    effectiveGuardItem,
    toSalary,
};
