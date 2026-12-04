'use strict';

/**
 * Reads shared by the contracts handlers: contracts (own table) and clients (P-04 table, read only).
 */

const { errors } = require('common');
const { doc, commands } = require('common/database');
const { CONTRACT, contractsTable } = require('../models/contract');

const CLIENT = 'CLIENT';
const CLIENT_STATUS = { ACTIVE: 'ACTIVE', ARCHIVED: 'ARCHIVED' };

function clientsTable() {
    return process.env.CLIENTS_TABLE;
}

const clientNotFound = () => errors.notFound('CLIENT_NOT_FOUND', 'Client not found');
const clientArchived = () => errors.conflict('CLIENT_ARCHIVED', 'This client is archived; restore it to add a contract');

/** The contract item with this id (consistent read), or null. */
async function getContract(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: contractsTable(), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === CONTRACT ? Item : null;
}

/** The client item with this id (consistent read), or null. */
async function getClient(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: clientsTable(), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === CLIENT ? Item : null;
}

/** The client item, which must exist (404 CLIENT_NOT_FOUND) and be ACTIVE (409 CLIENT_ARCHIVED). */
async function requireActiveClient(id) {
    const client = await getClient(id);
    if (!client) throw clientNotFound();
    if (client.status !== CLIENT_STATUS.ACTIVE) throw clientArchived();
    return client;
}

module.exports = { clientsTable, clientNotFound, clientArchived, getContract, getClient, requireActiveClient };
