'use strict';

/**
 * Helpers shared by the F-04 team member routes (deactivate, reactivate, set password).
 * getUser is also used by POST /auth/change-password (F-05).
 */

const { errors, ids } = require('common');
const { doc, commands, transactWrite } = require('common/database');
const { USER, STATUS, usersTable } = require('../models/user');

const userNotFound = () => errors.notFound('USER_NOT_FOUND', 'Team member not found');

/** The lowercase {userId} path parameter. A value that is not a UUID is 404 USER_NOT_FOUND (plan section 1.2). */
function pathUserId(params) {
    const value = params && params.userId;
    if (!ids.isUuid(value)) throw userNotFound();
    return value.toLowerCase();
}

/** The user item with this id (strongly consistent read), or null. Guard items are never returned. */
async function getUser(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: usersTable(), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === USER ? Item : null;
}

/**
 * Sets a member's status. Returns the user item after the call.
 * - Already in that status: nothing is written, the stored item is returned (updatedAt unchanged).
 * - Unknown member: 404 USER_NOT_FOUND.
 * - requireActiveId: the update is written only while that member (the caller) is still ACTIVE, in one
 *   transaction. Used by deactivate, so two members deactivating each other at the same moment can
 *   never leave the team without an ACTIVE account. If the caller was deactivated meanwhile: 401.
 */
async function setStatus(userId, status, { requireActiveId } = {}) {
    const TableName = usersTable();
    const now = ids.nowIso();
    const update = {
        TableName,
        Key: { id: userId },
        UpdateExpression: 'SET #status = :status, updatedAt = :now',
        ConditionExpression: 'entityType = :user AND #status <> :status',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':status': status, ':now': now, ':user': USER },
    };

    try {
        if (requireActiveId) {
            await transactWrite([
                { Update: update },
                {
                    ConditionCheck: {
                        TableName,
                        Key: { id: requireActiveId },
                        ConditionExpression: 'entityType = :user AND #status = :active',
                        ExpressionAttributeNames: { '#status': 'status' },
                        ExpressionAttributeValues: { ':user': USER, ':active': STATUS.ACTIVE },
                    },
                },
            ]);
        } else {
            await doc.send(new commands.UpdateCommand(update));
        }
    } catch (err) {
        const reasons = Array.isArray(err.reasons) ? err.reasons : null;
        const targetFailed = reasons ? reasons[0] === 'ConditionalCheckFailed' : err.name === 'ConditionalCheckFailedException';
        const callerFailed = reasons ? reasons[1] === 'ConditionalCheckFailed' : false;
        if (callerFailed) throw errors.unauthenticated();
        if (!targetFailed) throw err;
        // Not a user, or already in this status: the stored item decides.
    }

    const stored = await getUser(userId);
    if (!stored) throw userNotFound();
    return stored;
}

module.exports = { userNotFound, pathUserId, getUser, setStatus };
