'use strict';

const { handler, http, ids } = require('common');
const { transactWrite } = require('common/database');
const { conflict } = require('common/errors');
const { STATUS } = require('../models/contract');
const { placementsTable, newPlacementItem, toPlacement } = require('../models/placement');
const {
    EMPLOYEE_STATUS,
    pathContractId,
    contractNotFound,
    employeeNotFound,
    getContract,
    getClient,
    getEmployee,
    getPlacement,
    getEmployeeGuard,
} = require('../utils/store');
const {
    MAX_ATTEMPTS,
    sleep,
    describePlacement,
    isOutside,
    outsideContract,
    checkOverlap,
    guardPlacements,
    contractCheckItem,
    guardUpdateItem,
    isRetryable,
} = require('../utils/placementWrites');
const { validateDateRange } = require('../validators/contracts');
const { newPlacement } = require('../validators/placements');

/**
 * POST /contracts/{contractId}/placements
 * Body { id, employeeId, role, rateType: DAILY | MONTHLY, rateAmount, startDate, endDate? }.
 * The rate is in the client's billing currency (returned as "currency"). clientId is copied from the
 * contract. With no endDate in the body, the placement gets the contract's endDate (none if the contract
 * is open-ended).
 * 201 Placement
 * 200 Placement                        a placement with this id already exists (idempotent retry; stored item)
 * 400 VALIDATION_FAILED                includes endDate before startDate
 * 404 CONTRACT_NOT_FOUND               unknown id, or a path id that is not a UUID (checked before the body)
 * 404 EMPLOYEE_NOT_FOUND
 * 409 CONTRACT_ENDED
 * 409 EMPLOYEE_INACTIVE
 * 409 PLACEMENT_OUTSIDE_CONTRACT       starts before the contract, or ends (or starts) after the contract's end
 * 409 PLACEMENT_OVERLAP                same employee on this contract with overlapping dates;
 *                                      details: [{ field: 'placements', message: <placementId> }, ...]
 *
 * Reads (consistent): the placement id (idempotency), then in parallel the contract, the employee and the
 * employee's guard item on this contract; then the guard's placements (BatchGetItem) for the overlap check.
 * Write: one TransactWriteItems of
 *   - Put of the placement, attribute_not_exists(id);
 *   - ConditionCheck on the contract: still a CONTRACT, ACTIVE, and the placement still inside its dates
 *     (so a concurrent end or date edit of the contract cannot let the placement through);
 *   - Update of the guard: append the placement id and bump its version, conditional on the version read
 *     (or on the guard not existing), so a concurrent create for the same employee + contract fails.
 * A cancelled transaction re-reads and checks again (at most 3 attempts): a parallel retry of the same
 * request then returns 200, an ended contract 409 CONTRACT_ENDED, a new overlapping placement 409.
 */
module.exports.handler = handler.wrap(async ({ params, body }) => {
    const contractId = pathContractId(params);
    const input = validateDateRange(body, newPlacement);

    for (let attempt = 1; ; attempt += 1) {
        const stored = await getPlacement(input.id);
        if (stored) return http.ok(await describePlacement(stored));

        const [contract, employee, guard] = await Promise.all([
            getContract(contractId),
            getEmployee(input.employeeId),
            getEmployeeGuard(contractId, input.employeeId),
        ]);
        if (!contract) throw contractNotFound();
        if (!employee) throw employeeNotFound();
        if (contract.status !== STATUS.ACTIVE) {
            throw conflict('CONTRACT_ENDED', 'This contract has ended; it cannot get new placements');
        }
        if (employee.status !== EMPLOYEE_STATUS.ACTIVE) {
            throw conflict('EMPLOYEE_INACTIVE', 'This employee is inactive; reactivate them to place them on a contract');
        }

        const now = ids.nowIso();
        const placement = newPlacementItem(input, contract, now);
        if (isOutside(placement, contract)) throw outsideContract(contract);
        checkOverlap(placement, await guardPlacements(guard));

        try {
            await transactWrite([
                { Put: { TableName: placementsTable(), Item: placement, ConditionExpression: 'attribute_not_exists(id)' } },
                contractCheckItem(contract.id, placement, { activeOnly: true }),
                guardUpdateItem(contractId, input.employeeId, guard, placement.id, now),
            ]);
        } catch (err) {
            if (!isRetryable(err) || attempt >= MAX_ATTEMPTS) throw err;
            await sleep(100 * attempt);
            continue;
        }

        const client = await getClient(contract.clientId);
        return http.created(toPlacement(placement, { contract, client, employee }));
    }
});
