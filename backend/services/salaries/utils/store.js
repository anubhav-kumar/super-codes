'use strict';

/** Reads of the salaries and employees tables, path-ID handling and errors shared by the salaries handlers. */

const { errors, ids } = require('common');
const { doc, commands } = require('common/database');
const { SALARY, salariesTable } = require('../models/salary');

// Employee items carry this entityType (employees service, backend plan section 3.4); guards do not.
const EMPLOYEE = 'EMPLOYEE';

async function getById(TableName, id) {
    const { Item } = await doc.send(new commands.GetCommand({ TableName, Key: { id }, ConsistentRead: true }));
    return Item || null;
}

/** Any item of the salaries table by id (salary or guard), consistent read. null when absent. */
function getItem(id) {
    return getById(salariesTable(), id);
}

/** The salary item with this id, or null (guards are never returned). */
async function getSalary(id) {
    const item = await getItem(id);
    return item && item.entityType === SALARY ? item : null;
}

const salaryNotFound = () => errors.notFound('SALARY_NOT_FOUND', 'Salary entry not found');

/** The salary item with this id, or 404 SALARY_NOT_FOUND. */
async function requireSalary(id) {
    const item = await getSalary(id);
    if (!item) throw salaryNotFound();
    return item;
}

/** The lowercase {salaryId} path parameter, or null when it is not a UUID (no salary can have that id). */
function pathSalaryId(params) {
    const value = params && params.salaryId;
    return ids.isUuid(value) ? value.toLowerCase() : null;
}

const effectiveDateTaken = () =>
    errors.conflict('EFFECTIVE_DATE_TAKEN', 'This employee already has a salary entry with this effective-from date');

const employeeNotFound = () => errors.notFound('EMPLOYEE_NOT_FOUND', 'Employee not found');

/**
 * Throws 404 EMPLOYEE_NOT_FOUND unless an employee with this id exists (any status).
 * Employees are never deleted, so a check before the write is enough.
 */
async function requireEmployee(employeeId) {
    const item = await getById(process.env.EMPLOYEES_TABLE, employeeId);
    if (!item || item.entityType !== EMPLOYEE) throw employeeNotFound();
    return item;
}

module.exports = {
    getItem,
    getSalary,
    salaryNotFound,
    requireSalary,
    pathSalaryId,
    effectiveDateTaken,
    employeeNotFound,
    requireEmployee,
};
