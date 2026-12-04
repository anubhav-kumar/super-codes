'use strict';

/** Reads of the employees table and path-ID handling shared by the employees handlers. */

const { errors, ids } = require('common');
const { doc, commands, isConditionalCheckFailed } = require('common/database');
const { EMPLOYEE, employeesTable } = require('../models/employee');

/** Any item by id (employee or guard), consistent read. null when absent. */
async function getItem(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: employeesTable(), Key: { id }, ConsistentRead: true })
    );
    return Item || null;
}

/** The employee item with this id, or null (guards are never returned). */
async function getEmployee(id) {
    const item = await getItem(id);
    return item && item.entityType === EMPLOYEE ? item : null;
}

const employeeNotFound = () => errors.notFound('EMPLOYEE_NOT_FOUND', 'Employee not found');

/** The lowercase {employeeId} path parameter. A value that is not a UUID is 404 EMPLOYEE_NOT_FOUND (plan section 1.2). */
function pathEmployeeId(params) {
    const value = params && params.employeeId;
    if (!ids.isUuid(value)) throw employeeNotFound();
    return value.toLowerCase();
}

/** The employee item with this id, or 404 EMPLOYEE_NOT_FOUND. */
async function requireEmployee(id) {
    const item = await getEmployee(id);
    if (!item) throw employeeNotFound();
    return item;
}

// A concurrent status change can make the stored status differ from the one requested; read and retry.
const MAX_STATUS_ATTEMPTS = 3;

/**
 * Sets an employee's status (F-12) and returns the employee item after the call.
 * - Written only while the item is an employee in another status: then status and updatedAt change.
 * - Already in that status: nothing is written and the stored item is returned (updatedAt unchanged).
 * - Unknown id or a guard item: 404 EMPLOYEE_NOT_FOUND.
 * No other attribute is touched, so the employee stays in the byName GSI under every status.
 */
async function setEmployeeStatus(id, status) {
    for (let attempt = 1; ; attempt += 1) {
        try {
            const { Attributes } = await doc.send(
                new commands.UpdateCommand({
                    TableName: employeesTable(),
                    Key: { id },
                    UpdateExpression: 'SET #status = :status, #updatedAt = :now',
                    ConditionExpression: '#entityType = :employee AND #status <> :status',
                    ExpressionAttributeNames: { '#status': 'status', '#updatedAt': 'updatedAt', '#entityType': 'entityType' },
                    ExpressionAttributeValues: { ':status': status, ':now': ids.nowIso(), ':employee': EMPLOYEE },
                    ReturnValues: 'ALL_NEW',
                })
            );
            return Attributes;
        } catch (err) {
            if (!isConditionalCheckFailed(err)) throw err;
        }
        // Not an employee (404), or already in this status: the stored item decides.
        const stored = await requireEmployee(id);
        if (stored.status === status || attempt >= MAX_STATUS_ATTEMPTS) return stored;
    }
}

module.exports = { getItem, getEmployee, employeeNotFound, pathEmployeeId, requireEmployee, setEmployeeStatus };
