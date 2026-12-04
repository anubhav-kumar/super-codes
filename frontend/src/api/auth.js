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

/**
 * POST /auth/sign-in -> 200 Session ({ token, expiresAt, user }).
 * 401 INVALID_CREDENTIALS (wrong email or password) and 401 ACCOUNT_DEACTIVATED are normal errors here.
 */
export function signIn({ email, password }) {
    return request('/auth/sign-in', { method: 'POST', auth: false, body: { email, password } });
}

/**
 * POST /auth/sign-out -> 204, always. Sends the token so the server deletes that session.
 * Callers ignore failures: the device signs out either way.
 */
export function signOut({ signal } = {}) {
    return request('/auth/sign-out', { method: 'POST', signal });
}

/** GET /auth/me -> 200 User. Checks the stored token: a 401 signs the device out (client.js). Never cached. */
export function getCurrentUser({ signal } = {}) {
    return request('/auth/me', { cache: 'no-store', signal });
}

/**
 * POST /auth/change-password -> 200 User (the caller). Passwords are sent exactly as typed (not trimmed).
 * 400 WRONG_CURRENT_PASSWORD (never 401) means the current password is wrong and nothing changed.
 * The session stays valid: no new token is returned.
 */
export function changePassword({ currentPassword, newPassword }) {
    return request('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
}
