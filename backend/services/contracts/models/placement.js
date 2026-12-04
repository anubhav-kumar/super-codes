'use strict';

/**
 * Items of the placements table (backend plan section 3.8).
 *
 *   Placement item: { id, entityType: 'PLACEMENT', contractId, clientId, employeeId, role, rateType,
 *                     rateAmount, startDate, endDate?, createdAt, updatedAt }
 *
 * A placement is current on a date when startDate <= date and (endDate is absent or endDate >= date).
 */

const PLACEMENT = 'PLACEMENT';
const BY_CONTRACT_INDEX = 'byContract';
const BY_EMPLOYEE_INDEX = 'byEmployee';
const BY_CLIENT_INDEX = 'byClient';

function placementsTable() {
    return process.env.PLACEMENTS_TABLE;
}

module.exports = { PLACEMENT, BY_CONTRACT_INDEX, BY_EMPLOYEE_INDEX, BY_CLIENT_INDEX, placementsTable };
