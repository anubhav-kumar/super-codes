'use strict';

/**
 * Helpers for the routes on one client: GET (F-15), PUT (F-16), archive and restore (F-17).
 */

const { errors, ids } = require('common');
const { doc, commands } = require('common/database');
const { CLIENT, clientsTable } = require('../models/client');

const clientNotFound = () => errors.notFound('CLIENT_NOT_FOUND', 'Client not found');

/** The lowercase {clientId} path parameter. A value that is not a UUID is 404 CLIENT_NOT_FOUND (plan section 1.2). */
function pathClientId(params) {
    const value = params && params.clientId;
    if (!ids.isUuid(value)) throw clientNotFound();
    return value.toLowerCase();
}

/** The client item with this id (strongly consistent read), or 404 CLIENT_NOT_FOUND. */
async function getClientItem(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: clientsTable(), Key: { id }, ConsistentRead: true })
    );
    if (!Item || Item.entityType !== CLIENT) throw clientNotFound();
    return Item;
}

module.exports = { clientNotFound, pathClientId, getClientItem };
