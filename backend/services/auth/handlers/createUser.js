'use strict';

const { handler, http, errors, ids } = require('common');
const { validate } = require('common/validate');
const { doc, commands, transactWrite } = require('common/database');
const { hashPassword } = require('common/auth');
const { USER, usersTable, emailGuardId, newUserItem, emailGuardItem, toUser } = require('../models/user');
const { newAccount } = require('../validators/users');

const emailTaken = () => errors.conflict('EMAIL_TAKEN', 'An account with this email already exists');

async function getItem(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: usersTable(), Key: { id }, ConsistentRead: true })
    );
    return Item || null;
}

async function getUser(id) {
    const item = await getItem(id);
    return item && item.entityType === USER ? item : null;
}

const existing = (item) => http.ok(toUser(item), { 'Cache-Control': 'no-store' });

/**
 * POST /auth/users
 * Body { id, fullName, email, password }. Creates an ACTIVE team member (not signed in).
 * 201 User
 * 200 User           an account with this id already exists (idempotent retry; stored item, no comparison)
 * 400 VALIDATION_FAILED
 * 409 EMAIL_TAKEN    the email belongs to another account
 *
 * One transaction writes the EMAIL# guard and the user, each only if absent, so two accounts can
 * never share an email.
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const input = validate(body, newAccount);

    // Cheap check first, so a retry does not pay for a password hash.
    const stored = await getUser(input.id);
    if (stored) return existing(stored);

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
            { Put: { TableName, Item: emailGuardItem(user.email, user.id), ...ifAbsent } },
            { Put: { TableName, Item: user, ...ifAbsent } },
        ]);
    } catch (err) {
        if (!Array.isArray(err.reasons)) throw err;
        // A parallel retry of the same request may have won: the id decides first, then the email.
        const winner = await getUser(user.id);
        if (winner) return existing(winner);
        if (err.reasons[0] === 'ConditionalCheckFailed' || (await getItem(emailGuardId(user.email)))) {
            throw emailTaken();
        }
        throw err;
    }

    return http.created(toUser(user), { 'Cache-Control': 'no-store' });
});
