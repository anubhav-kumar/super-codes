'use strict';

const { handler, http } = require('common');
const { toClient } = require('../models/client');
const { pathClientId, getClientItem } = require('../utils/clients');

/**
 * GET /clients/{clientId}
 * 200 Client             every field, unset optional fields null; ACTIVE and ARCHIVED clients alike
 * 404 CLIENT_NOT_FOUND   unknown id, or an id that is not a UUID
 *
 * One GetItem (consistent read), so a client is readable right after it was created or edited.
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const item = await getClientItem(pathClientId(params));
    return http.ok(toClient(item));
});
