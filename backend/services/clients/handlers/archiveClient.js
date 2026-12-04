'use strict';

const { handler, http } = require('common');
const { STATUS, toClient } = require('../models/client');
const { pathClientId, setClientStatus } = require('../utils/clients');

/**
 * POST /clients/{clientId}/archive
 * Body: none (any body is ignored).
 * 200 Client             status ARCHIVED (also when it already was; then nothing changes)
 * 404 CLIENT_NOT_FOUND   unknown id, or an id that is not a UUID
 *
 * Clients are never deleted. An archived client leaves the default (ACTIVE) list of GET /clients,
 * cannot get new contracts (F-21) and is skipped by bulk invoice generation (F-33).
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const stored = await setClientStatus(pathClientId(params), STATUS.ARCHIVED);
    return http.ok(toClient(stored));
});
