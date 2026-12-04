'use strict';

/**
 * Reads shared by the contracts handlers: contracts and placements (own tables) and clients
 * (P-04 table, read only).
 */

const { errors } = require('common');
const { doc, commands, batchGetAll } = require('common/database');
const { CONTRACT, contractsTable } = require('../models/contract');
const { PLACEMENT, BY_CONTRACT_INDEX, placementsTable } = require('../models/placement');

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

/**
 * The client items with these ids, as a Map id -> item (one BatchGetItem per 100 distinct ids,
 * UnprocessedKeys retried). Ids with no client item are absent from the Map.
 * Only the fields the Contract and Placement shapes need are read (companyName, billingCurrency).
 */
async function getClientsById(clientIds) {
    const items = await batchGetAll(
        clientsTable(),
        [...new Set(clientIds)].map((id) => ({ id })),
        {
            ProjectionExpression: '#id, #entityType, #companyName, #billingCurrency',
            ExpressionAttributeNames: {
                '#id': 'id',
                '#entityType': 'entityType',
                '#companyName': 'companyName',
                '#billingCurrency': 'billingCurrency',
            },
        }
    );
    return new Map(items.filter((item) => item.entityType === CLIENT).map((item) => [item.id, item]));
}

/**
 * Number of placements of a contract that are current on `today` ('YYYY-MM-DD'):
 * startDate <= today and (no endDate or endDate >= today). Query byContract with Select COUNT,
 * following LastEvaluatedKey so the count is complete.
 */
async function countCurrentPlacements(contractId, today) {
    let count = 0;
    let ExclusiveStartKey;
    do {
        const out = await doc.send(
            new commands.QueryCommand({
                TableName: placementsTable(),
                IndexName: BY_CONTRACT_INDEX,
                KeyConditionExpression: '#contractId = :contractId AND #startDate <= :today',
                FilterExpression: '#entityType = :placement AND (attribute_not_exists(#endDate) OR #endDate >= :today)',
                ExpressionAttributeNames: {
                    '#contractId': 'contractId',
                    '#startDate': 'startDate',
                    '#endDate': 'endDate',
                    '#entityType': 'entityType',
                },
                ExpressionAttributeValues: { ':contractId': contractId, ':today': today, ':placement': PLACEMENT },
                Select: 'COUNT',
                ...(ExclusiveStartKey ? { ExclusiveStartKey } : {}),
            })
        );
        count += out.Count || 0;
        ExclusiveStartKey = out.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return count;
}

module.exports = {
    clientsTable,
    clientNotFound,
    clientArchived,
    getContract,
    getClient,
    requireActiveClient,
    getClientsById,
    countCurrentPlacements,
};
