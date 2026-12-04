'use strict';

const { handler, http } = require('common');
const { toPlacement } = require('../models/placement');
const { getEmployee, getEmployeePlacements, getContractsById, getClientsById } = require('../utils/store');
const { employeePlacementsQuery } = require('../validators/placements');

/**
 * GET /contracts/placements?employeeId=uuid                    (unpaged)
 * 200 { items: [Placement, ...], nextToken: null }
 *     every placement of the employee on every contract (current and past, ACTIVE and ENDED contracts),
 *     startDate newest first; empty for an unknown employee. The frontend puts current ones first and
 *     links each to /contracts/{contractId}.
 * 400 VALIDATION_FAILED   employeeId missing or not a UUID
 *
 * Reads: Query byEmployee on placements (all pages, entityType = PLACEMENT), then in parallel one
 * BatchGetItem on contracts (contractReference), one BatchGetItem on clients (clientName, currency) and
 * one GetItem on employees (employeeName, employeeCode). Nothing else is read when there are no placements.
 * Placements just written may take a moment to appear (GSI reads are eventually consistent).
 */
module.exports.handler = handler.wrap(async ({ query }) => {
    const { employeeId } = employeePlacementsQuery(query);

    const placementItems = await getEmployeePlacements(employeeId);
    if (placementItems.length === 0) return http.ok({ items: [], nextToken: null });

    const [contracts, clients, employee] = await Promise.all([
        getContractsById(placementItems.map((item) => item.contractId)),
        getClientsById(placementItems.map((item) => item.clientId)),
        getEmployee(employeeId),
    ]);

    const items = placementItems.map((item) =>
        toPlacement(item, {
            contract: contracts.get(item.contractId) || null,
            client: clients.get(item.clientId) || null,
            employee,
        })
    );
    return http.ok({ items, nextToken: null });
});
