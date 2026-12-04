'use strict';

const { handler, http, errors } = require('common');
const { validate, string } = require('common/validate');
const { doc, commands } = require('common/database');
const { DUMMY_HASH, verifyPassword, createSession } = require('common/auth');
const { USER, STATUS, usersTable, emailGuardId, toSession } = require('../models/user');
const { password } = require('../validators/users');

const signInBody = {
    email: string({ max: 254 }),
    password: password({ min: 1, max: 128 }),
};

const invalidCredentials = () => new errors.AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password');
const accountDeactivated = () => new errors.AppError(401, 'ACCOUNT_DEACTIVATED', 'This account is deactivated');

async function getItem(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: usersTable(), Key: { id }, ConsistentRead: true })
    );
    return Item || null;
}

/** The user item for a trimmed, lowercased email, or null. EMAIL#<email> guard -> userId -> user. */
async function findUserByEmail(email) {
    const guard = await getItem(emailGuardId(email));
    if (!guard || typeof guard.userId !== 'string') return null;
    const user = await getItem(guard.userId);
    return user && user.entityType === USER ? user : null;
}

/**
 * POST /auth/sign-in                                         (no auth)
 * Body { email, password }. Email is trimmed and lowercased; the password is used exactly as sent.
 * 200 Session
 * 400 VALIDATION_FAILED     a field missing or too long
 * 401 INVALID_CREDENTIALS   unknown email or wrong password (same message for both)
 * 401 ACCOUNT_DEACTIVATED   only after the password matched
 *
 * An unknown email still runs a password check against DUMMY_HASH, so the response time does not
 * reveal whether the email exists.
 */
module.exports.handler = handler.wrap(
    async ({ body }) => {
        const input = validate(body, signInBody);
        const user = await findUserByEmail(input.email.toLowerCase());

        const matches = await verifyPassword(input.password, user ? user.passwordHash : DUMMY_HASH);
        if (!user || !matches) throw invalidCredentials();
        if (user.status !== STATUS.ACTIVE) throw accountDeactivated();

        const session = await createSession(user.id);
        return http.ok(toSession(session, user), { 'Cache-Control': 'no-store' });
    },
    { auth: false }
);
