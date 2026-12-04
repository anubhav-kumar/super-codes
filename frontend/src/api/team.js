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
