import { request, requestAllPages } from './client.js';

/** Clients (API contract P-04, service clients: /clients). Every call sends the token. */

/**
 * POST /clients -> 201 Client (status ACTIVE), or 200 Client when a client with this `id` already exists (retry).
 * `id` is generated on the device. Optional fields left empty are not sent.
 * 400 VALIDATION_FAILED: details [{ field, message }] with the body's field names.
 */
export function createClient(data) {
    return request('/clients', { method: 'POST', body: data });
}

/**
 * GET /clients?status=ALL&limit=500 (every page, following nextToken) -> { items: [ClientSummary], nextToken: null }.
 * ClientSummary: { id, companyName, country, billingCurrency, status: 'ACTIVE' | 'ARCHIVED' }, sorted by companyName.
 * Always every status and the same URL, so one cached response serves the Clients list, its filters and
 * ClientSelect offline. Filtering and search happen on the device.
 */
export function listClients({ signal } = {}) {
    return requestAllPages('/clients?status=ALL&limit=500', { signal });
}

/**
 * GET /clients/{clientId} -> 200 Client, or 404 CLIENT_NOT_FOUND (also for an id that is not a UUID).
 * Client: { id, companyName, country, billingAddress, contactName, contactEmail, contactPhone,
 *   taxRegistrationNumber, billingCurrency, taxLabel, taxRate (percent, 15 = 15 %), paymentTermsDays,
 *   status: 'ACTIVE' | 'ARCHIVED', notes, createdAt, updatedAt }. Optional fields are null when empty.
 */
export function getClient(clientId, { signal } = {}) {
    return request(`/clients/${encodeURIComponent(clientId)}`, { signal });
}

/**
 * PUT /clients/{clientId} -> 200 Client. Full replace: the same fields and rules as POST /clients, without `id`.
 * Optional fields left out are cleared. Status and createdAt do not change.
 * 400 VALIDATION_FAILED (details [{ field, message }]), 404 CLIENT_NOT_FOUND.
 */
export function updateClient(clientId, data) {
    return request(`/clients/${encodeURIComponent(clientId)}`, { method: 'PUT', body: data });
}

/**
 * Archives or restores a client. `status` is 'ARCHIVED' or 'ACTIVE'. No request body.
 *   POST /clients/{clientId}/archive -> 200 Client (status ARCHIVED; also when it already was)
 *   POST /clients/{clientId}/restore -> 200 Client (status ACTIVE; also when it already was)
 *   404 CLIENT_NOT_FOUND (unknown id or not a UUID). Clients are never deleted.
 */
export function setClientStatus(clientId, status) {
    const action = status === 'ARCHIVED' ? 'archive' : 'restore';
    return request(`/clients/${encodeURIComponent(clientId)}/${action}`, { method: 'POST' });
}
