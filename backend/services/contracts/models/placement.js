'use strict';

/**
 * Items of the placements table (backend plan section 3.8).
 *
 *   Placement item: { id, entityType: 'PLACEMENT', contractId, clientId, employeeId, role, rateType,
 *                     rateAmount, startDate, endDate?, createdAt, updatedAt }
 *
 *   Employee guard: { id: 'EMPLOYEE#<contractId>#<employeeId>', entityType: 'GUARD', placementIds: [...],
 *                     version: N, updatedAt }
 *     One per employee + contract: the ids of every placement of that employee on that contract. The
 *     overlap check reads it (consistently) instead of the eventually consistent byContract GSI, and every
 *     create (F-25), edit and end (F-26) writes it in the same transaction with a version condition, so two
 *     concurrent writes for the same employee + contract cannot both pass the check. It has no contractId, employeeId, clientId or
 *     startDate attribute, so it never appears in a GSI.
 *
 * A placement is current on a date when startDate <= date and (endDate is absent or endDate >= date).
 * contractReference, clientName, currency, employeeName and employeeCode are not stored: the public
 * Placement shape reads them live from the contract, client and employee items.
 */

const PLACEMENT = 'PLACEMENT';
const GUARD = 'GUARD';
const RATE_TYPES = ['DAILY', 'MONTHLY'];
const OPEN_END = '9999-12-31';
const BY_CONTRACT_INDEX = 'byContract';
const BY_EMPLOYEE_INDEX = 'byEmployee';
const BY_CLIENT_INDEX = 'byClient';

function placementsTable() {
    return process.env.PLACEMENTS_TABLE;
}

const orNull = (value) => (value === undefined ? null : value);

/** Id of the guard item of an employee on a contract. */
function employeeGuardId(contractId, employeeId) {
    return `EMPLOYEE#${contractId}#${employeeId}`;
}

/**
 * A new placement item from validated newPlacement input and its contract item. clientId is copied from
 * the contract; endDate is the input's, else the contract's endDate, else absent (open-ended).
 */
function newPlacementItem(input, contract, now) {
    const item = {
        id: input.id,
        entityType: PLACEMENT,
        contractId: contract.id,
        clientId: contract.clientId,
        employeeId: input.employeeId,
        role: input.role,
        rateType: input.rateType,
        rateAmount: input.rateAmount,
        startDate: input.startDate,
        createdAt: now,
        updatedAt: now,
    };
    const endDate = input.endDate !== null ? input.endDate : contract.endDate;
    if (endDate !== undefined && endDate !== null) item.endDate = endDate;
    return item;
}

/** True when the date ranges of two placements share at least one day (no endDate = open-ended). */
function datesOverlap(a, b) {
    return a.startDate <= (b.endDate || OPEN_END) && b.startDate <= (a.endDate || OPEN_END);
}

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

module.exports = {
    PLACEMENT,
    GUARD,
    RATE_TYPES,
    BY_CONTRACT_INDEX,
    BY_EMPLOYEE_INDEX,
    BY_CLIENT_INDEX,
    placementsTable,
    employeeGuardId,
    newPlacementItem,
    datesOverlap,
    toPlacement,
};
