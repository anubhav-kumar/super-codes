import { request } from './client.js';

/**
 * Auth service (API contract P-01). Setup and sign-in calls pass `auth: false`: they send no token,
 * and a 401 from them is a normal error, not a signed-out session.
 */

/** GET /auth/setup-status -> { setupRequired }. Always from the network (also NetworkOnly in the service worker). */
export function getSetupStatus({ signal } = {}) {
    return request('/auth/setup-status', { auth: false, cache: 'no-store', signal });
}

/**
 * POST /auth/setup -> 201 Session ({ token, expiresAt, user }).
 * `id` is generated on the device. 409 SETUP_ALREADY_DONE means an account already exists.
 */
export function setupFirstAccount({ id, fullName, email, password }) {
    return request('/auth/setup', { method: 'POST', auth: false, body: { id, fullName, email, password } });
}
