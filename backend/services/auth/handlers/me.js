'use strict';

const { handler, http, errors } = require('common');
const { doc, commands } = require('common/database');
const { USER, usersTable, toUser } = require('../models/user');

/**
 * GET /auth/me
 * 200 User   the signed-in member (the frontend calls this on start to check its stored token)
 * 401 UNAUTHENTICATED   (from handler.wrap: missing, unknown or expired token, or a member not ACTIVE)
 */
module.exports.handler = handler.wrap(async ({ user }) => {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: usersTable(), Key: { id: user.id }, ConsistentRead: true })
    );
    if (!Item || Item.entityType !== USER) throw errors.unauthenticated();
    return http.ok(toUser(Item), { 'Cache-Control': 'no-store' });
});
