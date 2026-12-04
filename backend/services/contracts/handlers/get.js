'use strict';

const { handler, http } = require('common');
const { pathContractId, requireContract, getClient, getContractPlacements, contractDetails } = require('../utils/store');

/**
 * GET /contracts/{contractId}
 * 200 ContractDetails = Contract + { placements: [Placement, ...] }
 *     every placement of the contract, startDate newest first (the frontend puts current ones first);
 *     ACTIVE and ENDED contracts alike
 * 404 CONTRACT_NOT_FOUND   unknown id, or an id that is not a UUID
 *
 * Reads: GetItem on contracts (consistent), then in parallel GetItem on clients (clientName, currency)
 * and Query byContract on placements (all pages), then one BatchGetItem on employees for the
 * employee names and codes (de-duplicated ids, UnprocessedKeys retried).
 * Placements just written may take a moment to appear (GSI reads are eventually consistent).
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const contract = await requireContract(pathContractId(params));

    const [client, placementItems] = await Promise.all([
        getClient(contract.clientId),
        getContractPlacements(contract.id),
    ]);
    return http.ok(await contractDetails(contract, client, placementItems));
});
