'use strict';

const { handler, http, errors } = require('common');

/**
 * GET /health?clientTs=<ISO timestamp>                       (no auth)
 * 200 { status, serverTimestamp, clientTimestamp }  (clientTimestamp is null when clientTs is missing)
 * 400 VALIDATION_FAILED when clientTs is present but not a valid timestamp.
 */
module.exports.handler = handler.wrap(
    async ({ query }) => {
        const clientTs = Object.prototype.hasOwnProperty.call(query, 'clientTs') ? query.clientTs : undefined;

        if (clientTs !== undefined && (clientTs === null || clientTs === '' || Number.isNaN(Date.parse(clientTs)))) {
            throw errors.validationFailed([{ field: 'clientTs', message: 'must be a valid ISO 8601 timestamp' }]);
        }

        return http.ok(
            {
                status: 'ok',
                serverTimestamp: new Date().toISOString(),
                clientTimestamp: clientTs === undefined ? null : clientTs,
            },
            { 'Cache-Control': 'no-store' }
        );
    },
    { auth: false }
);
