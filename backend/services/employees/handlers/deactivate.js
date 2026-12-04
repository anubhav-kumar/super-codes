'use strict';

const { handler, http } = require('common');
const { STATUS, toEmployee } = require('../models/employee');
const { pathEmployeeId, setEmployeeStatus } = require('../utils/store');

/**
 * POST /employees/{employeeId}/deactivate
 * Body: none (ignored).
 * 200 Employee              status INACTIVE (also when it already was; then nothing changes)
 * 404 EMPLOYEE_NOT_FOUND    unknown id, an id that is not a UUID, or the id of a guard item
 *
 * Employees are never deleted: an INACTIVE employee leaves the default (ACTIVE) list and stays readable
 * by id, so later records keep their names. Existing placements are not changed.
 * The response holds contact and bank details: never cached, nothing logged.
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const stored = await setEmployeeStatus(pathEmployeeId(params), STATUS.INACTIVE);
    return http.ok(toEmployee(stored), { 'Cache-Control': 'no-store' });
});
