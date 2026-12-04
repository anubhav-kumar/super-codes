'use strict';

const { handler, http, ids } = require('common');
const { transactWrite } = require('common/database');
const { conflict } = require('common/errors');
const { CONTRACT, STATUS, contractsTable } = require('../models/contract');
const { GUARD, placementsTable, employeeGuardId, newPlacementItem, datesOverlap, toPlacement } = require('../models/placement');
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
    getPlacementsById,
} = require('../utils/store');
const { validateDateRange } = require('../validators/contracts');
const { newPlacement } = require('../validators/placements');

const MAX_ATTEMPTS = 3;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
        if (stored) return http.ok(await describe(stored));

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
        if (isOutside(placement, contract)) {
            throw conflict('PLACEMENT_OUTSIDE_CONTRACT', `The placement must be within the contract dates (${contractRange(contract)})`);
        }

        const others = guard ? await getPlacementsById(guard.placementIds || []) : [];
        const overlapping = others.filter((p) => p.contractId === contractId && datesOverlap(p, placement));
        if (overlapping.length > 0) {
            throw conflict(
                'PLACEMENT_OVERLAP',
                'This employee already has a placement on this contract for overlapping dates',
                overlapping.map((p) => ({ field: 'placements', message: p.id }))
            );
        }

        try {
            await transactWrite([
                { Put: { TableName: placementsTable(), Item: placement, ConditionExpression: 'attribute_not_exists(id)' } },
                contractCheckItem(contract.id, placement),
                guardUpdateItem(contractId, input.employeeId, placement.id, guard, now),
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

/** Public Placement of a stored item, with its contract, client and employee read live. */
async function describe(item) {
    const [contract, client, employee] = await Promise.all([
        getContract(item.contractId),
        getClient(item.clientId),
        getEmployee(item.employeeId),
    ]);
    return toPlacement(item, { contract, client, employee });
}

/**
 * True when the placement starts before the contract, or the contract has an end date and the placement
 * ends after it or starts after it (a placement with no endDate of its own gets the contract's).
 */
function isOutside(placement, contract) {
    if (placement.startDate < contract.startDate) return true;
    if (contract.endDate === undefined) return false;
    return placement.startDate > contract.endDate || placement.endDate > contract.endDate;
}

function contractRange(contract) {
    return contract.endDate === undefined
        ? `from ${contract.startDate}, open-ended`
        : `${contract.startDate} to ${contract.endDate}`;
}

/** Transaction item: the contract is still ACTIVE and the placement still fits inside its dates. */
function contractCheckItem(contractId, placement) {
    const names = { '#entityType': 'entityType', '#status': 'status', '#startDate': 'startDate', '#endDate': 'endDate' };
    const values = { ':contract': CONTRACT, ':active': STATUS.ACTIVE, ':start': placement.startDate };
    let endCondition = 'attribute_not_exists(#endDate)';
    if (placement.endDate !== undefined) {
        endCondition = '(attribute_not_exists(#endDate) OR #endDate >= :end)';
        values[':end'] = placement.endDate;
    }
    return {
        ConditionCheck: {
            TableName: contractsTable(),
            Key: { id: contractId },
            ConditionExpression: `#entityType = :contract AND #status = :active AND #startDate <= :start AND ${endCondition}`,
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
        },
    };
}

/** Transaction item: append the placement to the employee's guard on this contract, if nobody changed it. */
function guardUpdateItem(contractId, employeeId, placementId, guard, now) {
    const names = {
        '#entityType': 'entityType',
        '#placementIds': 'placementIds',
        '#version': 'version',
        '#updatedAt': 'updatedAt',
    };
    const values = { ':guard': GUARD, ':empty': [], ':new': [placementId], ':zero': 0, ':one': 1, ':now': now };
    // Every name and value must be used, so #id and :version are added only with the condition that uses them.
    let condition;
    if (guard) {
        condition = '#entityType = :guard AND #version = :version';
        values[':version'] = guard.version;
    } else {
        condition = 'attribute_not_exists(#id)';
        names['#id'] = 'id';
    }
    return {
        Update: {
            TableName: placementsTable(),
            Key: { id: employeeGuardId(contractId, employeeId) },
            UpdateExpression:
                'SET #entityType = :guard, #placementIds = list_append(if_not_exists(#placementIds, :empty), :new),' +
                ' #version = if_not_exists(#version, :zero) + :one, #updatedAt = :now',
            ConditionExpression: condition,
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
        },
    };
}

/** A transaction cancelled by a failed condition or a conflicting concurrent transaction: re-read and retry. */
function isRetryable(err) {
    return Array.isArray(err && err.reasons) &&
        err.reasons.some((code) => code === 'ConditionalCheckFailed' || code === 'TransactionConflict');
}
