import { request } from './client.js';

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
