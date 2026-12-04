'use strict';

/** Reads of the employees table and path-ID handling shared by the employees handlers. */

const { errors, ids } = require('common');
const { doc, commands } = require('common/database');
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

module.exports = { getItem, getEmployee, employeeNotFound, pathEmployeeId, requireEmployee };
