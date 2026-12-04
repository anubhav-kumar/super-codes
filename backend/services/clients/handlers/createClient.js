'use strict';

const { handler, http, ids } = require('common');
const { validate } = require('common/validate');
const { doc, commands, isConditionalCheckFailed } = require('common/database');
const { CLIENT, clientsTable, newClientItem, toClient } = require('../models/client');
const { newClient } = require('../validators/clients');

/**
 * POST /clients
 * Body { id, companyName, country, billingAddress, contactName?, contactEmail?, contactPhone?,
 *        taxRegistrationNumber?, billingCurrency, taxLabel, taxRate, paymentTermsDays, notes? }.
 * 201 Client   status ACTIVE
 * 200 Client   a client with this id already exists (idempotent retry; stored item, no comparison)
 * 400 VALIDATION_FAILED
 *
 * One conditional PutItem (attribute_not_exists(id)); on a failed condition the stored item is returned.
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const input = validate(body, newClient);
    const client = newClientItem(input, ids.nowIso());
    const TableName = clientsTable();

    try {
        await doc.send(
            new commands.PutCommand({ TableName, Item: client, ConditionExpression: 'attribute_not_exists(id)' })
        );
    } catch (err) {
        if (!isConditionalCheckFailed(err)) throw err;
        const { Item } = await doc.send(
            new commands.GetCommand({ TableName, Key: { id: client.id }, ConsistentRead: true })
        );
        if (Item && Item.entityType === CLIENT) return http.ok(toClient(Item));
        throw err;
    }

    return http.created(toClient(client));
});
