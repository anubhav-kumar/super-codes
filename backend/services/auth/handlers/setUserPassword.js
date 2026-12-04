'use strict';

const { handler, http, errors, ids } = require('common');
const { validate } = require('common/validate');
const { doc, commands } = require('common/database');
const { hashPassword } = require('common/auth');
const { USER, usersTable, toUser } = require('../models/user');
const { setPasswordBody } = require('../validators/users');
const { pathUserId, userNotFound } = require('../utils/teamMembers');

/**
 * POST /auth/users/{userId}/password
 * Body { newPassword }   8-128 characters, used exactly as sent (not trimmed).
 * 200 User
 * 400 VALIDATION_FAILED
 * 404 USER_NOT_FOUND        unknown id, or an id that is not a UUID
 * 409 USE_CHANGE_PASSWORD   userId is the caller: use POST /auth/change-password
 *
 * The old password stops working immediately. The member's sessions are not ended. Works for a
 * DEACTIVATED member too (the status is unchanged).
 */
module.exports.handler = handler.wrap(async ({ params, body, user }) => {
    const userId = pathUserId(params);
    if (userId === user.id) {
        throw errors.conflict('USE_CHANGE_PASSWORD', 'Use "Change password" to change your own password');
    }
    const input = validate(body, setPasswordBody);
    const passwordHash = await hashPassword(input.newPassword);

    let Attributes;
    try {
        ({ Attributes } = await doc.send(
            new commands.UpdateCommand({
                TableName: usersTable(),
                Key: { id: userId },
                UpdateExpression: 'SET passwordHash = :hash, updatedAt = :now',
                ConditionExpression: 'entityType = :user',
                ExpressionAttributeValues: { ':hash': passwordHash, ':now': ids.nowIso(), ':user': USER },
                ReturnValues: 'ALL_NEW',
            })
        ));
    } catch (err) {
        if (err && err.name === 'ConditionalCheckFailedException') throw userNotFound();
        throw err;
    }
    return http.ok(toUser(Attributes), { 'Cache-Control': 'no-store' });
});
