import { request, requestAllPages } from './client.js';

/** Contracts (API contract P-06, service contracts: /contracts). Every call sends the token. */

/**
 * POST /contracts -> 201 Contract (status ACTIVE), or 200 Contract when a contract with this `id` already exists (retry).
 * Body: { id, clientId, reference (1-100), startDate, endDate? (>= startDate), weeklyOffDays? (0-6 distinct codes
 *   MON..SUN, default ["SAT","SUN"]), notes? (<= 2000) }. `id` is generated on the device.
 * Contract: { id, clientId, clientName, currency (the client's billingCurrency), reference, startDate, endDate | null,
 *   weeklyOffDays, status: 'ACTIVE' | 'ENDED', notes | null, endedAt | null, createdAt, updatedAt }.
 * 400 VALIDATION_FAILED (details [{ field, message }]), 404 CLIENT_NOT_FOUND, 409 CLIENT_ARCHIVED.
 */
export function createContract(data) {
    return request('/contracts', { method: 'POST', body: data });
}

/**
 * GET /contracts?status=ALL&limit=100 (every page, following nextToken) -> { items: [ContractListItem], nextToken: null }.
 * ContractListItem = Contract + { currentPlacementCount } (current = startDate <= today (UTC) and (no endDate or
 * endDate >= today)). The server sorts by startDate, newest first.
 * Always every status and the same URL, so one cached response serves the Contracts list and all its filters
 * offline. Filtering by status and client happens on the device. 400 VALIDATION_FAILED (bad query).
 */
export function listContracts({ signal } = {}) {
    return requestAllPages('/contracts?status=ALL&limit=100', { signal });
}

/**
 * GET /contracts?clientId={clientId}&status=ALL&limit=100 (every page) -> { items: [ContractListItem], nextToken: null }.
 * One client's contracts, every status, for the Contracts section on client details. An unknown client gives [].
 */
export function listClientContracts(clientId, { signal } = {}) {
    return requestAllPages(`/contracts?clientId=${encodeURIComponent(clientId)}&status=ALL&limit=100`, { signal });
}

/**
 * GET /contracts/{contractId} -> 200 ContractDetails, or 404 CONTRACT_NOT_FOUND (also for an id that is not a UUID).
 * ContractDetails = Contract + { placements: [Placement] }: every placement of the contract (current and past),
 * startDate newest first. The device puts current placements first (utils/placements.js).
 * Placement: { id, contractId, contractReference, clientId, clientName, currency, employeeId, employeeName,
 *   employeeCode, role, rateType: 'DAILY' | 'MONTHLY', rateAmount, startDate, endDate | null, createdAt, updatedAt }.
 * clientName, currency, employeeName and employeeCode are read live and are null when the record is missing.
 * One GET with a stable URL, so a contract opened once is readable offline from the service worker cache.
 */
export function getContract(contractId, { signal } = {}) {
    return request(`/contracts/${encodeURIComponent(contractId)}`, { signal });
}

/**
 * PUT /contracts/{contractId} -> 200 Contract. Full replace of the editable fields:
 *   { reference (1-100), startDate, endDate (>= startDate) | null, weeklyOffDays: [...], notes (<= 2000) | null }.
 * The client cannot change (clientId is not sent). Allowed on ACTIVE and ENDED contracts; the status does not change.
 * 400 VALIDATION_FAILED (details [{ field, message }]; also an end date cleared on an ENDED contract),
 * 404 CONTRACT_NOT_FOUND, 409 PLACEMENT_OUTSIDE_CONTRACT (the new dates would leave placements outside;
 * details [{ field: 'placements', message: <placementId> }]).
 */
export function updateContract(contractId, data) {
    return request(`/contracts/${encodeURIComponent(contractId)}`, { method: 'PUT', body: data });
}

/**
 * POST /contracts/{contractId}/end with { endDate } (>= the contract's startDate) -> 200 ContractDetails, status
 * ENDED. Every placement with no end date or a later one now ends on endDate (the backend does it).
 * 400 VALIDATION_FAILED, 404 CONTRACT_NOT_FOUND, 409 CONTRACT_ENDED (already ended),
 * 409 PLACEMENTS_START_AFTER_END (details [{ field: 'placements', message: <placementId> }]).
 */
export function endContract(contractId, endDate) {
    return request(`/contracts/${encodeURIComponent(contractId)}/end`, { method: 'POST', body: { endDate } });
}
