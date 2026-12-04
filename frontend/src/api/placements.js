import { request, requestAllPages } from './client.js';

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

/**
 * F-26. PUT /contracts/placements/{placementId} -> 200 Placement. Full replace of the editable fields, same rules as
 * the create: { role, rateType, rateAmount, startDate, endDate | null }. The employee and contract cannot change.
 * endDate null on a contract with an end date is stored as the contract's end date. Allowed on Active and Ended
 * contracts. 400 VALIDATION_FAILED, 404 PLACEMENT_NOT_FOUND, 409 PLACEMENT_OUTSIDE_CONTRACT,
 * 409 PLACEMENT_OVERLAP (details [{ field: 'placements', message: <placementId> }]).
 */
export function updatePlacement(placementId, data) {
    return request(`/contracts/placements/${encodeURIComponent(placementId)}`, { method: 'PUT', body: data });
}

/**
 * F-26. POST /contracts/placements/{placementId}/end with { endDate } (on or after the placement's start) -> 200
 * Placement. 400 VALIDATION_FAILED, 404 PLACEMENT_NOT_FOUND, 409 PLACEMENT_OUTSIDE_CONTRACT (after the contract's
 * end), 409 PLACEMENT_OVERLAP (only when the new end is later than the current one and reaches another placement
 * of the employee on this contract).
 */
export function endPlacement(placementId, endDate) {
    return request(`/contracts/placements/${encodeURIComponent(placementId)}/end`, {
        method: 'POST',
        body: { endDate },
    });
}

/**
 * F-27. GET /contracts/placements?employeeId={employeeId} -> { items: [Placement], nextToken: null } (unpaged; read
 * through requestAllPages, which stops at the null nextToken). Every placement of the employee on every contract
 * (current and past, ACTIVE and ENDED contracts), startDate newest first; the device puts current ones first
 * (utils/placements.js currentFirst). An unknown employee gives []. 400 VALIDATION_FAILED (employeeId missing or
 * not a UUID). contractReference, clientName, currency, employeeName and employeeCode are read live and are null
 * when the record is missing. Read through an eventually consistent index, so a placement written a moment ago may
 * show a moment later. One GET with a stable URL, so an employee opened once is readable offline.
 */
export function listEmployeePlacements(employeeId, { signal } = {}) {
    return requestAllPages(`/contracts/placements?employeeId=${encodeURIComponent(employeeId)}`, { signal });
}
