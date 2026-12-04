'use strict';

const { handler, http, errors, ids } = require('common');
const { validate } = require('common/validate');
const { doc, commands } = require('common/database');
const { hashPassword, verifyPassword } = require('common/auth');
const { USER, STATUS, usersTable, toUser } = require('../models/user');
const { changePasswordBody } = require('../validators/users');
const { getUser } = require('../utils/teamMembers');

const wrongCurrentPassword = () => errors.badRequest('WRONG_CURRENT_PASSWORD', 'Current password is incorrect');

/**
 * POST /auth/change-password
 * Body { currentPassword, newPassword }   1-128 and 8-128 characters, used exactly as sent (not trimmed).
 * 200 User
 * 400 VALIDATION_FAILED
 * 400 WRONG_CURRENT_PASSWORD   nothing changes. Never 401, so the frontend does not sign the user out.
 *
 * The old password stops working immediately. The current session (and any other session) stays valid.
 * The update is conditional on the stored hash that was verified, so a password changed by someone else
 * in between is not overwritten: that request gets WRONG_CURRENT_PASSWORD.
 */
module.exports.handler = handler.wrap(async ({ body, user }) => {
    const input = validate(body, changePasswordBody);

    const stored = await getUser(user.id);
    if (!stored || stored.status !== STATUS.ACTIVE) throw errors.unauthenticated();
    if (!(await verifyPassword(input.currentPassword, stored.passwordHash))) throw wrongCurrentPassword();

    const passwordHash = await hashPassword(input.newPassword);
    let Attributes;
    try {
        ({ Attributes } = await doc.send(
            new commands.UpdateCommand({
                TableName: usersTable(),
                Key: { id: user.id },
                UpdateExpression: 'SET passwordHash = :hash, updatedAt = :now',
                ConditionExpression: 'entityType = :user AND #status = :active AND passwordHash = :oldHash',
                ExpressionAttributeNames: { '#status': 'status' },
                ExpressionAttributeValues: {
                    ':hash': passwordHash,
                    ':now': ids.nowIso(),
                    ':user': USER,
                    ':active': STATUS.ACTIVE,
                    ':oldHash': stored.passwordHash,
                },
                ReturnValues: 'ALL_NEW',
            })
        ));
    } catch (err) {
        if (!err || err.name !== 'ConditionalCheckFailedException') throw err;
        // Changed in between: deactivated (or gone) -> 401; password changed by someone else -> 400.
        const now = await getUser(user.id);
        if (!now || now.status !== STATUS.ACTIVE) throw errors.unauthenticated();
        throw wrongCurrentPassword();
    }
    return http.ok(toUser(Attributes), { 'Cache-Control': 'no-store' });
});
