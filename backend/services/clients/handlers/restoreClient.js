'use strict';

const { handler, http } = require('common');
const { STATUS, toClient } = require('../models/client');
const { pathClientId, setClientStatus } = require('../utils/clients');

/**
 * POST /clients/{clientId}/restore
 * Body: none (any body is ignored).
 * 200 Client             status ACTIVE (also when it already was; then nothing changes)
 * 404 CLIENT_NOT_FOUND   unknown id, or an id that is not a UUID
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const stored = await setClientStatus(pathClientId(params), STATUS.ACTIVE);
    return http.ok(toClient(stored));
});
