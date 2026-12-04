'use strict';

const { handler, http } = require('common');
const { STATUS, toUser } = require('../models/user');
const { pathUserId, setStatus } = require('../utils/teamMembers');

/**
 * POST /auth/users/{userId}/reactivate
 * 200 User             status ACTIVE (also when it already was; then nothing changes)
 * 404 USER_NOT_FOUND   unknown id, or an id that is not a UUID
 *
 * The member can sign in again with their current password. Their old sessions also work again if
 * they have not expired (sessions are not deleted on deactivation).
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const userId = pathUserId(params);
    const stored = await setStatus(userId, STATUS.ACTIVE);
    return http.ok(toUser(stored), { 'Cache-Control': 'no-store' });
});
