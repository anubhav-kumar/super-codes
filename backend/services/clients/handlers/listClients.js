'use strict';

const { handler, http } = require('common');
const { queryPage } = require('common/database');
const { LIST_PK, BY_NAME_INDEX, clientsTable, toClientSummary } = require('../models/client');
const { listQuery } = require('../validators/clients');

/**
 * GET /clients?status=ACTIVE|ARCHIVED|ALL&limit=100&nextToken=...
 * 200 { items: [ClientSummary, ...], nextToken: string | null }   sorted by companyName, case-insensitive
 * 400 VALIDATION_FAILED   bad status, limit or nextToken (every bad parameter listed)
 *
 * One Query on the byName index (listPk = "CLIENT", ascending nameSort), with a status filter unless ALL.
 * The filter runs after Limit, so a page can hold fewer than `limit` items while nextToken is not null.
 */
module.exports.handler = handler.wrap(async ({ query }) => {
    const { status, limit, nextToken } = listQuery(query);

    const params = {
        TableName: clientsTable(),
        IndexName: BY_NAME_INDEX,
        KeyConditionExpression: 'listPk = :pk',
        ExpressionAttributeValues: { ':pk': LIST_PK },
        ExpressionAttributeNames: {
            '#id': 'id',
            '#companyName': 'companyName',
            '#country': 'country',
            '#billingCurrency': 'billingCurrency',
            '#status': 'status',
        },
        ProjectionExpression: '#id, #companyName, #country, #billingCurrency, #status',
        ScanIndexForward: true,
    };
    if (status !== 'ALL') {
        params.FilterExpression = '#status = :status';
        params.ExpressionAttributeValues[':status'] = status;
    }

    const page = await queryPage(params, { limit, nextToken });
    return http.ok({ items: page.items.map(toClientSummary), nextToken: page.nextToken });
});
