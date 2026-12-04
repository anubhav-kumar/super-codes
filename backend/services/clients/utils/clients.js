'use strict';

/**
 * Helpers for the routes on one client: GET (F-15), PUT (F-16), archive and restore (F-17).
 */

const { errors, ids } = require('common');
const { doc, commands, isConditionalCheckFailed } = require('common/database');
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

/**
 * Sets a client's status (F-17 archive / restore) and returns the client item after the call.
 * - Changed: one UpdateItem (entityType = CLIENT AND status <> the new status) sets status and updatedAt.
 * - Already in that status: nothing is written, the stored item is returned (updatedAt unchanged).
 * - Unknown client: 404 CLIENT_NOT_FOUND; nothing is created.
 */
async function setClientStatus(id, status) {
    try {
        const { Attributes } = await doc.send(
            new commands.UpdateCommand({
                TableName: clientsTable(),
                Key: { id },
                UpdateExpression: 'SET #status = :status, updatedAt = :now',
                ConditionExpression: 'entityType = :client AND #status <> :status',
                ExpressionAttributeNames: { '#status': 'status' },
                ExpressionAttributeValues: { ':status': status, ':now': ids.nowIso(), ':client': CLIENT },
                ReturnValues: 'ALL_NEW',
            })
        );
        return Attributes;
    } catch (err) {
        if (!isConditionalCheckFailed(err)) throw err;
        // Not a client, or already in this status: the stored item decides.
        return getClientItem(id);
    }
}

module.exports = { clientNotFound, pathClientId, getClientItem, setClientStatus };
