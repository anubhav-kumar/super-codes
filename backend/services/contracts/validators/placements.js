'use strict';

/**
 * Request rules for placements.
 * placementFields: the editable fields of a placement (F-25 create; F-26 edit uses the same rules).
 * newPlacement: placementFields plus the client-generated id and the employeeId (F-25).
 * Validate with validateDateRange (validators/contracts.js), which adds endDate >= startDate.
 * employeePlacementsQuery: the query string of GET /contracts/placements (F-27).
 */

const { validate, string, uuid, date, enumOf, money } = require('common/validate');
const { RATE_TYPES } = require('../models/placement');

const placementFields = {
    role: string({ max: 100 }),
    rateType: enumOf(RATE_TYPES),
    // In the client's billing currency; > 0, at most 999999999.99 and 2 decimals.
    rateAmount: money({ min: 0, exclusiveMin: true }),
    startDate: date(),
    endDate: date({ optional: true }),
};

const newPlacement = {
    id: uuid(),
    employeeId: uuid(),
    ...placementFields,
};

/**
 * GET /contracts/placements query: employeeId (required uuid). Returns { employeeId } (lowercase) or throws
 * 400 VALIDATION_FAILED. Other query parameters are ignored.
 */
function employeePlacementsQuery(query) {
    return validate(query, { employeeId: uuid() });
}

module.exports = { placementFields, newPlacement, employeePlacementsQuery };
