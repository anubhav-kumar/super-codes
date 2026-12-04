'use strict';

/**
 * Pieces shared by the placement writes: create (F-25, handlers/createPlacement.js) and edit / end
 * (F-26, editPlacement below, used by handlers/updatePlacement.js and handlers/endPlacement.js).
 *
 * Every placement write is one TransactWriteItems with
 *   - the placement write itself (Put on create, conditional Update on edit / end);
 *   - a ConditionCheck on the contract (contractCheckItem): the placement still fits inside its dates;
 *   - an Update of the employee guard item (guardUpdateItem), conditional on the version read, so two
 *     concurrent writes for the same employee + contract cannot both pass the overlap check.
 */

const { ids } = require('common');
const { transactWrite } = require('common/database');
const { conflict } = require('common/errors');
const { CONTRACT, STATUS, contractsTable } = require('../models/contract');
const { PLACEMENT, GUARD, placementsTable, employeeGuardId, datesOverlap, toPlacement } = require('../models/placement');
const {
    placementNotFound,
    getContract,
    getClient,
    getEmployee,
    getPlacement,
    getEmployeeGuard,
    getPlacementsById,
} = require('./store');

const MAX_ATTEMPTS = 3;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Public Placement of a stored item, with its contract, client and employee read live. */
async function describePlacement(item) {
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

/** 409 PLACEMENT_OUTSIDE_CONTRACT naming the contract's dates. */
function outsideContract(contract) {
    return conflict('PLACEMENT_OUTSIDE_CONTRACT', `The placement must be within the contract dates (${contractRange(contract)})`);
}

/**
 * 409 PLACEMENT_OVERLAP when one of `others` (placement items listed by the guard) is another placement of
 * the same employee on the same contract whose dates overlap `placement`. The placement itself is ignored.
 */
function checkOverlap(placement, others) {
    const overlapping = others.filter(
        (p) =>
            p.id !== placement.id &&
            p.contractId === placement.contractId &&
            p.employeeId === placement.employeeId &&
            datesOverlap(p, placement)
    );
    if (overlapping.length > 0) {
        throw conflict(
            'PLACEMENT_OVERLAP',
            'This employee already has a placement on this contract for overlapping dates',
            overlapping.map((p) => ({ field: 'placements', message: p.id }))
        );
    }
}

/** The placement items listed by a guard item (consistent reads); [] without a guard. */
function guardPlacements(guard) {
    return guard ? getPlacementsById(guard.placementIds || []) : Promise.resolve([]);
}

/**
 * Transaction item: the contract is still a contract and the placement still fits inside its dates.
 * activeOnly (create): the contract must also still be ACTIVE. Edits and ends are allowed on ENDED
 * contracts, so they check only the dates.
 */
function contractCheckItem(contractId, placement, { activeOnly }) {
    const names = { '#entityType': 'entityType', '#startDate': 'startDate', '#endDate': 'endDate' };
    const values = { ':contract': CONTRACT, ':start': placement.startDate };
    let condition = '#entityType = :contract AND #startDate <= :start';
    if (activeOnly) {
        names['#status'] = 'status';
        values[':active'] = STATUS.ACTIVE;
        condition += ' AND #status = :active';
    }
    if (placement.endDate !== undefined) {
        condition += ' AND (attribute_not_exists(#endDate) OR #endDate >= :end)';
        values[':end'] = placement.endDate;
    } else {
        condition += ' AND attribute_not_exists(#endDate)';
    }
    return {
        ConditionCheck: {
            TableName: contractsTable(),
            Key: { id: contractId },
            ConditionExpression: condition,
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
        },
    };
}

/**
 * Transaction item: write the employee's guard on this contract with `placementIds` (the ids read plus
 * the placement being written) and bump its version, if nobody changed it since the read (or, with no
 * guard read, if it still does not exist).
 */
function guardUpdateItem(contractId, employeeId, guard, placementId, now) {
    const read = guard ? guard.placementIds || [] : [];
    const placementIds = read.includes(placementId) ? read : [...read, placementId];
    const names = {
        '#entityType': 'entityType',
        '#placementIds': 'placementIds',
        '#version': 'version',
        '#updatedAt': 'updatedAt',
    };
    const values = { ':guard': GUARD, ':ids': placementIds, ':zero': 0, ':one': 1, ':now': now };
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
                'SET #entityType = :guard, #placementIds = :ids,' +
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

/**
 * Edit or end a stored placement (F-26): the shared flow of PUT /contracts/placements/{placementId} and
 * POST /contracts/placements/{placementId}/end. Returns the public Placement after the write.
 *
 * changesFor(stored, contract) returns the new { role, rateType, rateAmount, startDate, endDate } (endDate
 * null = the contract's endDate, or open-ended on an open-ended contract) or throws (e.g. 400). The
 * employee and the contract of a placement never change. Allowed on ACTIVE and ENDED contracts.
 *
 * Reads (consistent): the placement (404 PLACEMENT_NOT_FOUND), then in parallel its contract and its
 * employee's guard on that contract, then the guard's placements. Checks: dates inside the contract
 * (409 PLACEMENT_OUTSIDE_CONTRACT), no overlap with the employee's other placements on the contract
 * (409 PLACEMENT_OVERLAP). Write: one TransactWriteItems of
 *   - Update of the placement, conditional on what was read (same contract, startDate, endDate, updatedAt);
 *   - ConditionCheck on the contract: the new dates still fit inside its dates;
 *   - Update of the guard: placementIds unchanged (the placement is added if missing), version bumped,
 *     conditional on the version read, so a concurrent create or edit for the same employee + contract fails.
 * A cancelled transaction re-reads and checks again (at most 3 attempts), then 500.
 */
async function editPlacement(placementId, changesFor) {
    for (let attempt = 1; ; attempt += 1) {
        const stored = await getPlacement(placementId);
        if (!stored) throw placementNotFound();

        const [contract, guard] = await Promise.all([
            getContract(stored.contractId),
            getEmployeeGuard(stored.contractId, stored.employeeId),
        ]);
        // Contracts are never deleted, so this is a broken item: 500.
        if (!contract) throw new Error('contract of the placement not found');

        const changes = changesFor(stored, contract);
        const now = ids.nowIso();
        const placement = {
            ...stored,
            role: changes.role,
            rateType: changes.rateType,
            rateAmount: changes.rateAmount,
            startDate: changes.startDate,
            updatedAt: now,
        };
        const endDate = changes.endDate !== null ? changes.endDate : contract.endDate;
        if (endDate === undefined) delete placement.endDate;
        else placement.endDate = endDate;

        if (isOutside(placement, contract)) throw outsideContract(contract);
        checkOverlap(placement, await guardPlacements(guard));

        try {
            await transactWrite([
                placementUpdateItem(stored, placement),
                contractCheckItem(contract.id, placement, { activeOnly: false }),
                guardUpdateItem(stored.contractId, stored.employeeId, guard, placement.id, now),
            ]);
        } catch (err) {
            if (!isRetryable(err) || attempt >= MAX_ATTEMPTS) throw err;
            await sleep(100 * attempt);
            continue;
        }

        const [client, employee] = await Promise.all([getClient(placement.clientId), getEmployee(placement.employeeId)]);
        return toPlacement(placement, { contract, client, employee });
    }
}

/**
 * Transaction item: SET the editable fields and updatedAt (REMOVE endDate when open-ended), if the placement
 * is still the one read: same contract, startDate, endDate and updatedAt.
 */
function placementUpdateItem(stored, placement) {
    const names = {
        '#entityType': 'entityType',
        '#contractId': 'contractId',
        '#role': 'role',
        '#rateType': 'rateType',
        '#rateAmount': 'rateAmount',
        '#startDate': 'startDate',
        '#endDate': 'endDate',
        '#updatedAt': 'updatedAt',
    };
    const values = {
        ':placement': PLACEMENT,
        ':contractId': stored.contractId,
        ':readStart': stored.startDate,
        ':readUpdatedAt': stored.updatedAt,
        ':role': placement.role,
        ':rateType': placement.rateType,
        ':rateAmount': placement.rateAmount,
        ':startDate': placement.startDate,
        ':now': placement.updatedAt,
    };
    let update = 'SET #role = :role, #rateType = :rateType, #rateAmount = :rateAmount, #startDate = :startDate, #updatedAt = :now';
    if (placement.endDate !== undefined) {
        update += ', #endDate = :endDate';
        values[':endDate'] = placement.endDate;
    } else {
        update += ' REMOVE #endDate';
    }
    let condition = '#entityType = :placement AND #contractId = :contractId AND #startDate = :readStart AND #updatedAt = :readUpdatedAt';
    if (stored.endDate !== undefined) {
        condition += ' AND #endDate = :readEnd';
        values[':readEnd'] = stored.endDate;
    } else {
        condition += ' AND attribute_not_exists(#endDate)';
    }
    return {
        Update: {
            TableName: placementsTable(),
            Key: { id: stored.id },
            UpdateExpression: update,
            ConditionExpression: condition,
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
        },
    };
}

module.exports = {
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
    editPlacement,
};
