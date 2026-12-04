'use strict';

const { handler, http, ids } = require('common');
const { doc, commands, isConditionalCheckFailed } = require('common/database');
const { contractsTable, newContractItem, toContract } = require('../models/contract');
const { getContract, getClient, requireActiveClient } = require('../utils/store');
const { newContract, validateContract } = require('../validators/contracts');

/**
 * POST /contracts
 * Body { id, clientId, reference, startDate, endDate?, weeklyOffDays?, notes? }. Creates an ACTIVE contract.
 * 201 Contract            clientName and currency (the client's billingCurrency) read live from the client
 * 200 Contract            a contract with this id already exists (idempotent retry; stored item, no comparison)
 * 400 VALIDATION_FAILED   includes endDate before startDate
 * 404 CLIENT_NOT_FOUND
 * 409 CLIENT_ARCHIVED
 *
 * Order: validate, existing id (200), client exists and is ACTIVE, one PutItem with attribute_not_exists(id).
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const input = validateContract(body, newContract);

    const stored = await getContract(input.id);
    if (stored) return http.ok(toContract(stored, await getClient(stored.clientId)));

    const client = await requireActiveClient(input.clientId);
    const contract = newContractItem(input, ids.nowIso());

    try {
        await doc.send(
            new commands.PutCommand({
                TableName: contractsTable(),
                Item: contract,
                ConditionExpression: 'attribute_not_exists(id)',
            })
        );
    } catch (err) {
        if (!isConditionalCheckFailed(err)) throw err;
        // A parallel retry of the same request won: return what it stored.
        const winner = await getContract(contract.id);
        if (!winner) throw err;
        return http.ok(toContract(winner, await getClient(winner.clientId)));
    }

    return http.created(toContract(contract, client));
});
