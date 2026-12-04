'use strict';

/**
 * Items of the placements table (backend plan section 3.8).
 *
 *   Placement item: { id, entityType: 'PLACEMENT', contractId, clientId, employeeId, role, rateType,
 *                     rateAmount, startDate, endDate?, createdAt, updatedAt }
 *
 * A placement is current on a date when startDate <= date and (endDate is absent or endDate >= date).
 * contractReference, clientName, currency, employeeName and employeeCode are not stored: the public
 * Placement shape reads them live from the contract, client and employee items.
 */

const PLACEMENT = 'PLACEMENT';
const BY_CONTRACT_INDEX = 'byContract';
const BY_EMPLOYEE_INDEX = 'byEmployee';
const BY_CLIENT_INDEX = 'byClient';

function placementsTable() {
    return process.env.PLACEMENTS_TABLE;
}

const orNull = (value) => (value === undefined ? null : value);

/**
 * Public Placement object: every documented field, null when unset.
 * contract (contracts table item) supplies contractReference; client (clients table item) supplies
 * clientName (companyName) and currency (billingCurrency); employee (employees table item) supplies
 * employeeName (fullName) and employeeCode. Each may be null when it cannot be read; its fields are then null.
 */
function toPlacement(item, { contract, client, employee }) {
    return {
        id: item.id,
        contractId: item.contractId,
        contractReference: contract ? contract.reference : null,
        clientId: item.clientId,
        clientName: client ? orNull(client.companyName) : null,
        currency: client ? orNull(client.billingCurrency) : null,
        employeeId: item.employeeId,
        employeeName: employee ? orNull(employee.fullName) : null,
        employeeCode: employee ? orNull(employee.employeeCode) : null,
        role: item.role,
        rateType: item.rateType,
        rateAmount: item.rateAmount,
        startDate: item.startDate,
        endDate: orNull(item.endDate),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
}

module.exports = { PLACEMENT, BY_CONTRACT_INDEX, BY_EMPLOYEE_INDEX, BY_CLIENT_INDEX, placementsTable, toPlacement };
