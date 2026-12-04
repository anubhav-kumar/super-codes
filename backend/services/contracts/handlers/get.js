'use strict';

const { handler, http } = require('common');
const { toContract } = require('../models/contract');
const { toPlacement } = require('../models/placement');
const {
    pathContractId,
    requireContract,
    getClient,
    getContractPlacements,
    getEmployeesById,
} = require('../utils/store');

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
    const employees = placementItems.length > 0
        ? await getEmployeesById(placementItems.map((item) => item.employeeId))
        : new Map();

    const placements = placementItems.map((item) =>
        toPlacement(item, { contract, client, employee: employees.get(item.employeeId) || null })
    );
    return http.ok({ ...toContract(contract, client), placements });
});
