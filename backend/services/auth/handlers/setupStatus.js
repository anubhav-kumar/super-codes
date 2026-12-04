'use strict';

const { handler, http } = require('common');
const { doc, commands } = require('common/database');
const { SETUP_GUARD_ID, usersTable } = require('../models/user');

/**
 * GET /auth/setup-status                                     (no auth)
 * 200 { setupRequired: true }   while no account exists; false afterwards.
 * Reads the SETUP guard with a consistent read.
 */
module.exports.handler = handler.wrap(
    async () => {
        const { Item } = await doc.send(
            new commands.GetCommand({
                TableName: usersTable(),
                Key: { id: SETUP_GUARD_ID },
                ProjectionExpression: 'id',
                ConsistentRead: true,
            })
        );
        return http.ok({ setupRequired: !Item }, { 'Cache-Control': 'no-store' });
    },
    { auth: false }
);
