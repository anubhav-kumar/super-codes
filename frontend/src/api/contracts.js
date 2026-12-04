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
