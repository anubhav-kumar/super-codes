import { request } from './client.js';

/** Placements (API contract P-06, service contracts: /contracts/.../placements). Every call sends the token. */

/**
 * F-25. POST /contracts/{contractId}/placements -> 201 Placement, or 200 Placement when a placement with this `id`
 * already exists (retry after a lost response). `id` is generated on the device, once per visit.
 * Body: { id, employeeId, role (1-100), rateType: 'DAILY' | 'MONTHLY', rateAmount (JSON number > 0 and
 *   <= 999999999.99, at most 2 decimals, in the client's billing currency), startDate, endDate? (>= startDate) }.
 * With no endDate the placement gets the contract's endDate (none on an open-ended contract).
 * Placement: { id, contractId, contractReference, clientId, clientName, currency, employeeId, employeeName,
 *   employeeCode, role, rateType, rateAmount, startDate, endDate | null, createdAt, updatedAt }.
 * 400 VALIDATION_FAILED (details [{ field, message }], fields named as in the body), 404 CONTRACT_NOT_FOUND,
 * 404 EMPLOYEE_NOT_FOUND, 409 CONTRACT_ENDED, 409 EMPLOYEE_INACTIVE, 409 PLACEMENT_OUTSIDE_CONTRACT,
 * 409 PLACEMENT_OVERLAP (details [{ field: 'placements', message: <placementId> }]).
 * The contract's placements are read through an eventually consistent index, so GET /contracts/{contractId}
 * can miss the new placement for about a second (contract details merges it from this response).
 */
export function createPlacement(contractId, data) {
    return request(`/contracts/${encodeURIComponent(contractId)}/placements`, { method: 'POST', body: data });
}
