'use strict';

/** Reads of the employees table shared by the employees handlers. */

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

module.exports = { getItem, getEmployee };
