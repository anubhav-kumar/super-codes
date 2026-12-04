import { request, requestAllPages } from './client.js';

/** Team accounts (API contract P-01, service auth: /auth/users). Every call sends the token. */

/** GET /auth/users -> { items: [User], nextToken: null }, every member sorted by fullName. */
export function listTeamMembers({ signal } = {}) {
    return requestAllPages('/auth/users', { signal });
}

/**
 * POST /auth/users -> 201 User (ACTIVE), or 200 User when an account with this `id` already exists (retry).
 * `id` is generated on the device. 409 EMAIL_TAKEN: the email belongs to another account.
 * The new member is not signed in; the caller's session is unchanged.
 */
export function createTeamMember({ id, fullName, email, password }) {
    return request('/auth/users', { method: 'POST', body: { id, fullName, email, password } });
}

const memberPath = (id) => `/auth/users/${encodeURIComponent(id)}`;

/**
 * Deactivates or reactivates a member. `status` is 'DEACTIVATED' or 'ACTIVE'.
 *   POST /auth/users/{id}/deactivate -> 200 User (already DEACTIVATED: the stored User, nothing written)
 *     409 CANNOT_DEACTIVATE_SELF, 404 USER_NOT_FOUND (unknown id or not a UUID)
 *   POST /auth/users/{id}/reactivate -> 200 User (already ACTIVE, including the caller: the stored User)
 *     404 USER_NOT_FOUND
 * No request body. A deactivated member's next request gets 401; they sign in again after reactivation.
 */
export function setTeamMemberStatus(id, status) {
    const action = status === 'DEACTIVATED' ? 'deactivate' : 'reactivate';
    return request(`${memberPath(id)}/${action}`, { method: 'POST' });
}

/**
 * POST /auth/users/{id}/password { newPassword } -> 200 User (status unchanged; works for a DEACTIVATED member).
 * `newPassword` is 8-128 characters and not trimmed. The old password stops working at once.
 * 400 VALIDATION_FAILED (details on newPassword), 404 USER_NOT_FOUND, 409 USE_CHANGE_PASSWORD (the caller's own id).
 */
export function setTeamMemberPassword(id, newPassword) {
    return request(`${memberPath(id)}/password`, { method: 'POST', body: { newPassword } });
}
