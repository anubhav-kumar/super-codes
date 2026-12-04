'use strict';

/**
 * Items of the users table (backend plan section 3.1) and the public User / Session shapes.
 *
 *   User item:    { id, entityType: 'USER', fullName, email, passwordHash, status, createdAt, updatedAt }
 *   Email guard:  { id: 'EMAIL#<email>', entityType: 'GUARD', userId }
 *   Setup guard:  { id: 'SETUP', entityType: 'GUARD', userId, createdAt }   (exists once any account exists)
 */

const USER = 'USER';
const GUARD = 'GUARD';
const STATUS = { ACTIVE: 'ACTIVE', DEACTIVATED: 'DEACTIVATED' };
const SETUP_GUARD_ID = 'SETUP';

function usersTable() {
    return process.env.USERS_TABLE;
}

/** Guard key for an email that is already trimmed and lowercased. */
function emailGuardId(email) {
    return `EMAIL#${email}`;
}

function newUserItem({ id, fullName, email, passwordHash, now }) {
    return {
        id,
        entityType: USER,
        fullName,
        email,
        passwordHash,
        status: STATUS.ACTIVE,
        createdAt: now,
        updatedAt: now,
    };
}

function emailGuardItem(email, userId) {
    return { id: emailGuardId(email), entityType: GUARD, userId };
}

function setupGuardItem(userId, now) {
    return { id: SETUP_GUARD_ID, entityType: GUARD, userId, createdAt: now };
}

/** Public User object. Never includes passwordHash. */
function toUser(item) {
    return {
        id: item.id,
        fullName: item.fullName,
        email: item.email,
        status: item.status,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
}

/** Public Session object: { token, expiresAt, user }. */
function toSession({ token, expiresAt }, userItem) {
    return { token, expiresAt, user: toUser(userItem) };
}

module.exports = {
    USER,
    GUARD,
    STATUS,
    SETUP_GUARD_ID,
    usersTable,
    emailGuardId,
    newUserItem,
    emailGuardItem,
    setupGuardItem,
    toUser,
    toSession,
};
