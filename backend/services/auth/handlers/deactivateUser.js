'use strict';

const { handler, http, errors } = require('common');
const { STATUS, toUser } = require('../models/user');
const { pathUserId, setStatus } = require('../utils/teamMembers');

/**
 * POST /auth/users/{userId}/deactivate
 * 200 User                     status DEACTIVATED (also when it already was; then nothing changes)
 * 404 USER_NOT_FOUND           unknown id, or an id that is not a UUID
 * 409 CANNOT_DEACTIVATE_SELF   userId is the caller
 *
 * Sessions are not deleted: common/auth.authenticate requires status ACTIVE on every request, so the
 * member's session gets 401 UNAUTHENTICATED on its next request.
 * The write only happens while the caller is still ACTIVE (one transaction), so at least one ACTIVE
 * account always remains.
 */
module.exports.handler = handler.wrap(async ({ params, user }) => {
    const userId = pathUserId(params);
    if (userId === user.id) {
        throw errors.conflict('CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own account');
    }
    const stored = await setStatus(userId, STATUS.DEACTIVATED, { requireActiveId: user.id });
    return http.ok(toUser(stored), { 'Cache-Control': 'no-store' });
});
