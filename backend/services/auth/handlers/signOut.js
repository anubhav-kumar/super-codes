'use strict';

const { handler, http } = require('common');
const { bearerToken, deleteSession } = require('common/auth');

/**
 * POST /auth/sign-out                     (no auth check; send the token if you have it)
 * No request body. Deletes the session of the presented bearer token.
 * 204 always, also with a missing, malformed, unknown or expired token.
 */
const signOut = handler.wrap(
    async ({ event }) => {
        await deleteSession(bearerToken(event));
        return http.noContent();
    },
    { auth: false }
);

// The route takes no body: drop it, so a stray body can never turn the 204 into 400 INVALID_JSON.
module.exports.handler = (event) => signOut({ ...(event || {}), body: null, isBase64Encoded: false });
