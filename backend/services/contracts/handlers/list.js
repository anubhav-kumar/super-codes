'use strict';

const { handler, http } = require('common');
const { queryPage } = require('common/database');
const { todayUtc } = require('common/dates');
const { LIST_PK, BY_CLIENT_INDEX, BY_ALL_INDEX, contractsTable, toContract } = require('../models/contract');
const { getClientsById, countCurrentPlacements } = require('../utils/store');
const { listQuery } = require('../validators/contracts');

/**
 * GET /contracts?status=ACTIVE|ENDED|ALL&clientId=uuid&limit=50&nextToken=...
 * 200 { items: [ContractListItem, ...], nextToken: string | null }   startDate newest first
 *     ContractListItem = Contract + { currentPlacementCount }
 * 400 VALIDATION_FAILED   bad status, clientId, limit or nextToken (every bad parameter listed)
 *
 * One Query on byClient (clientId given) or byAll (listPk = "CONTRACT"), descending startDate, with a
 * status filter unless ALL. The filter runs after Limit, so a page can hold fewer than `limit` items
 * while nextToken is not null. Then, for the page: clientName and currency from one BatchGetItem on
 * clients, and currentPlacementCount from one Query byContract per contract, in parallel
 * (current = startDate <= today (UTC) and (no endDate or endDate >= today)).
 */
module.exports.handler = handler.wrap(async ({ query }) => {
    const { status, clientId, limit, nextToken } = listQuery(query);

    const params = clientId
        ? {
              TableName: contractsTable(),
              IndexName: BY_CLIENT_INDEX,
              KeyConditionExpression: '#clientId = :clientId',
              ExpressionAttributeNames: { '#clientId': 'clientId' },
              ExpressionAttributeValues: { ':clientId': clientId },
              ScanIndexForward: false,
          }
        : {
              TableName: contractsTable(),
              IndexName: BY_ALL_INDEX,
              KeyConditionExpression: '#listPk = :listPk',
              ExpressionAttributeNames: { '#listPk': 'listPk' },
              ExpressionAttributeValues: { ':listPk': LIST_PK },
              ScanIndexForward: false,
          };
    if (status !== 'ALL') {
        params.FilterExpression = '#status = :status';
        params.ExpressionAttributeNames['#status'] = 'status';
        params.ExpressionAttributeValues[':status'] = status;
    }

    const page = await queryPage(params, { limit, nextToken });
    if (page.items.length === 0) return http.ok({ items: [], nextToken: page.nextToken });

    const today = todayUtc();
    const [clients, counts] = await Promise.all([
        getClientsById(page.items.map((item) => item.clientId)),
        Promise.all(page.items.map((item) => countCurrentPlacements(item.id, today))),
    ]);

    const items = page.items.map((item, i) => ({
        ...toContract(item, clients.get(item.clientId) || null),
        currentPlacementCount: counts[i],
    }));
    return http.ok({ items, nextToken: page.nextToken });
});
