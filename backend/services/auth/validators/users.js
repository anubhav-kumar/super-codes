'use strict';

/**
 * Request rules shared by the auth handlers.
 * newAccount is used by POST /auth/setup (F-01) and POST /auth/users (F-03).
 * setPasswordBody is used by POST /auth/users/{userId}/password (F-04).
 * changePasswordBody is used by POST /auth/change-password (F-05).
 */

const { string, email, uuid } = require('common/validate');

/**
 * password({ min = 8, max = 128 }): a required string, NOT trimmed (spaces are part of a password).
 * Length is counted on the value exactly as sent.
 */
function password({ min = 8, max = 128 } = {}) {
    return (value, path, problems) => {
        if (value === undefined || value === null || value === '') {
            problems.push({ field: path, message: 'is required' });
            return null;
        }
        if (typeof value !== 'string') {
            problems.push({ field: path, message: 'must be a string' });
            return undefined;
        }
        if (value.length < min) {
            problems.push({ field: path, message: `must be at least ${min} characters` });
            return undefined;
        }
        if (value.length > max) {
            problems.push({ field: path, message: `must be at most ${max} characters` });
            return undefined;
        }
        return value;
    };
}

const newAccount = {
    id: uuid(),
    fullName: string({ max: 100 }),
    email: email(),
    password: password(),
};

const setPasswordBody = {
    newPassword: password(),
};

const changePasswordBody = {
    currentPassword: password({ min: 1, max: 128 }),
    newPassword: password(),
};

module.exports = { password, newAccount, setPasswordBody, changePasswordBody };
