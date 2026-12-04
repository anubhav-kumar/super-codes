'use strict';

const { handler, http } = require('common');
const { scanAll } = require('common/database');
const { USER, usersTable, toUser } = require('../models/user');

const byName = (a, b) => {
    const x = a.fullName.toLowerCase();
    const y = b.fullName.toLowerCase();
    if (x !== y) return x < y ? -1 : 1;
    return a.email < b.email ? -1 : a.email > b.email ? 1 : 0;
};

/**
 * GET /auth/users                                            (unpaged)
 * 200 { items: [User, ...], nextToken: null }   every member (ACTIVE and DEACTIVATED), sorted by
 *                                               fullName case-insensitively (ties: email)
 *
 * Scan of the users table (a handful of members, backend plan section 3.1), guard items filtered out.
 * Strongly consistent, so a member added or deactivated a moment ago shows up as such.
 */
module.exports.handler = handler.wrap(async () => {
    const items = await scanAll({
        TableName: usersTable(),
        FilterExpression: 'entityType = :user',
        ExpressionAttributeValues: { ':user': USER },
        ConsistentRead: true,
    });
    const users = items.map(toUser).sort(byName);
    return http.ok({ items: users, nextToken: null }, { 'Cache-Control': 'no-store' });
});
