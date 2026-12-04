'use strict';

const { handler, http, errors, ids } = require('common');
const { validate } = require('common/validate');
const { doc, commands, transactWrite } = require('common/database');
const { hashPassword, createSession } = require('common/auth');
const {
    SETUP_GUARD_ID,
    usersTable,
    newUserItem,
    emailGuardItem,
    setupGuardItem,
    toSession,
} = require('../models/user');
const { newAccount } = require('../validators/users');

const setupAlreadyDone = () =>
    errors.conflict('SETUP_ALREADY_DONE', 'An account already exists. Please sign in.');

async function setupExists() {
    const { Item } = await doc.send(
        new commands.GetCommand({
            TableName: usersTable(),
            Key: { id: SETUP_GUARD_ID },
            ProjectionExpression: 'id',
            ConsistentRead: true,
        })
    );
    return Boolean(Item);
}

/**
 * POST /auth/setup                                           (no auth)
 * Body { id, fullName, email, password }. Creates the first ACTIVE account and signs it in.
 * 201 Session
 * 400 VALIDATION_FAILED
 * 409 SETUP_ALREADY_DONE   any account exists (also a retry after a successful setup)
 *
 * One transaction writes the SETUP guard, the EMAIL# guard and the user, each only if absent,
 * so two simultaneous setups can never both succeed.
 */
module.exports.handler = handler.wrap(
    async ({ body }) => {
        const input = validate(body, newAccount);

        // Cheap check first, so a retry does not pay for a password hash.
        if (await setupExists()) throw setupAlreadyDone();

        const now = ids.nowIso();
        const user = newUserItem({
            id: input.id,
            fullName: input.fullName,
            email: input.email,
            passwordHash: await hashPassword(input.password),
            now,
        });
        const TableName = usersTable();
        const ifAbsent = { ConditionExpression: 'attribute_not_exists(id)' };

        try {
            await transactWrite([
                { Put: { TableName, Item: setupGuardItem(user.id, now), ...ifAbsent } },
                { Put: { TableName, Item: emailGuardItem(user.email, user.id), ...ifAbsent } },
                { Put: { TableName, Item: user, ...ifAbsent } },
            ]);
        } catch (err) {
            // Every item is written together with the SETUP guard, so any existing item means an
            // account exists. A transaction conflict means a parallel setup: re-check the guard.
            if (Array.isArray(err.reasons) && (err.reasons.includes('ConditionalCheckFailed') || (await setupExists()))) {
                throw setupAlreadyDone();
            }
            throw err;
        }

        const session = await createSession(user.id);
        return http.created(toSession(session, user));
    },
    { auth: false }
);
