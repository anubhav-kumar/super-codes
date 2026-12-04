import { request } from './client.js';

/** Clients (API contract P-04, service clients: /clients). Every call sends the token. */

/**
 * POST /clients -> 201 Client (status ACTIVE), or 200 Client when a client with this `id` already exists (retry).
 * `id` is generated on the device. Optional fields left empty are not sent.
 * 400 VALIDATION_FAILED: details [{ field, message }] with the body's field names.
 */
export function createClient(data) {
    return request('/clients', { method: 'POST', body: data });
}
