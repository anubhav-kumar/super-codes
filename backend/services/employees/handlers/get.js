'use strict';

const { handler, http } = require('common');
const { toEmployee } = require('../models/employee');
const { pathEmployeeId, requireEmployee } = require('../utils/store');

/**
 * GET /employees/{employeeId}
 * 200 Employee              every field; bank.accountNumber in full (the frontend masks it)
 * 404 EMPLOYEE_NOT_FOUND    unknown id, an id that is not a UUID, or the id of a guard item
 *
 * Consistent read, so an employee is readable right after it was added or edited.
 * The response holds contact and bank details: authenticated route, never cached, nothing logged.
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const item = await requireEmployee(pathEmployeeId(params));
    return http.ok(toEmployee(item), { 'Cache-Control': 'no-store' });
});
