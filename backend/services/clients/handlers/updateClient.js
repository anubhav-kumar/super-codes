'use strict';

const { handler, http, ids } = require('common');
const { validate } = require('common/validate');
const { doc, commands, isConditionalCheckFailed } = require('common/database');
const { CLIENT, EDITABLE_FIELDS, clientsTable, nameSort, editableAttributes, toClient } = require('../models/client');
const { clientFields } = require('../validators/clients');
const { pathClientId, clientNotFound } = require('../utils/clients');

/**
 * PUT /clients/{clientId}
 * Body: the editable fields of POST /clients, same rules, without id (full replace).
 * 200 Client             status and createdAt unchanged; optional fields left out, null or blank are cleared
 * 400 VALIDATION_FAILED
 * 404 CLIENT_NOT_FOUND   unknown id, or an id that is not a UUID (checked before the body)
 *
 * One conditional UpdateItem (entityType = CLIENT) that SETs the given fields, nameSort and updatedAt,
 * REMOVEs the cleared optional fields, and returns the item as stored (ALL_NEW).
 */
module.exports.handler = handler.wrap(async ({ params, body }) => {
    const id = pathClientId(params);
    const input = validate(body, clientFields);

    const set = { ...editableAttributes(input), nameSort: nameSort(input.companyName, id), updatedAt: ids.nowIso() };
    const remove = EDITABLE_FIELDS.filter((field) => !(field in set));

    const names = { '#entityType': 'entityType' };
    const values = { ':client': CLIENT };
    const setParts = Object.keys(set).map((field) => {
        names[`#${field}`] = field;
        values[`:${field}`] = set[field];
        return `#${field} = :${field}`;
    });
    const removeParts = remove.map((field) => {
        names[`#${field}`] = field;
        return `#${field}`;
    });

    let UpdateExpression = `SET ${setParts.join(', ')}`;
    if (removeParts.length > 0) UpdateExpression += ` REMOVE ${removeParts.join(', ')}`;

    try {
        const { Attributes } = await doc.send(
            new commands.UpdateCommand({
                TableName: clientsTable(),
                Key: { id },
                UpdateExpression,
                ConditionExpression: '#entityType = :client',
                ExpressionAttributeNames: names,
                ExpressionAttributeValues: values,
                ReturnValues: 'ALL_NEW',
            })
        );
        return http.ok(toClient(Attributes));
    } catch (err) {
        if (isConditionalCheckFailed(err)) throw clientNotFound();
        throw err;
    }
});
