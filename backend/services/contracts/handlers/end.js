'use strict';

const { handler, http, ids } = require('common');
const { validate, date } = require('common/validate');
const { transactWrite, isConditionalCheckFailed } = require('common/database');
const { conflict, validationFailed } = require('common/errors');
const { CONTRACT, STATUS, contractsTable } = require('../models/contract');
const { PLACEMENT, placementsTable } = require('../models/placement');
const { pathContractId, requireContract, getClient, getContractPlacements, contractDetails } = require('../utils/store');

const TRANSACTION_SIZE = 100; // DynamoDB TransactWriteItems limit
const MAX_ATTEMPTS = 3;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * POST /contracts/{contractId}/end
 * Body { endDate: 'YYYY-MM-DD' } (on or after the contract's startDate; the frontend defaults it to today).
 * Sets status ENDED, endDate and endedAt, and gives every placement with no endDate or a later one
 * endDate = the contract's endDate.
 * 200 ContractDetails                  status ENDED, placements trimmed, startDate newest first
 *                                      (also when the contract is already ENDED with this same endDate: a retry)
 * 400 VALIDATION_FAILED                endDate missing / not a date / before the contract's startDate
 * 404 CONTRACT_NOT_FOUND               unknown id, or an id that is not a UUID (checked before the body)
 * 409 CONTRACT_ENDED                   already ended with another endDate
 * 409 PLACEMENTS_START_AFTER_END       some placement starts after endDate;
 *                                      details: [{ field: 'placements', message: <placementId> }, ...]
 *
 * Writes: TransactWriteItems in chunks of at most 100 items, run one after another. The contract
 * update (condition entityType = CONTRACT and status = ACTIVE) is the last item of the last chunk, so a
 * contract with at most 99 placements to trim is ended in one atomic transaction, and with more the
 * contract becomes ENDED only after every placement chunk succeeded. Each placement update is
 * conditional (same contract, startDate <= endDate, no endDate or endDate >= endDate), so repeating it
 * is harmless. A failed request leaves the contract ACTIVE and can simply be sent again.
 * A retry on a contract already ENDED with the same endDate trims any placement still past the end date
 * (e.g. one the eventually consistent byContract GSI did not show the first time) and returns 200.
 * A cancelled transaction (a placement or the contract changed after the read) re-reads and tries again,
 * at most 3 attempts.
 */
module.exports.handler = handler.wrap(async ({ params, body }) => {
    const id = pathContractId(params);
    const { endDate } = validate(body, { endDate: date() });

    for (let attempt = 1; ; attempt += 1) {
        const contract = await requireContract(id);
        const alreadyEnded = contract.status === STATUS.ENDED;
        if (alreadyEnded && contract.endDate !== endDate) {
            throw conflict('CONTRACT_ENDED', 'This contract has already ended');
        }
        if (endDate < contract.startDate) {
            throw validationFailed([{ field: 'endDate', message: "must be on or after the contract's startDate" }]);
        }

        const [client, placements] = await Promise.all([getClient(contract.clientId), getContractPlacements(id)]);
        const startAfter = placements.filter((p) => p.startDate > endDate);
        if (startAfter.length > 0) {
            throw conflict(
                'PLACEMENTS_START_AFTER_END',
                'Some placements start after this end date; change them first',
                startAfter.map((p) => ({ field: 'placements', message: p.id }))
            );
        }

        const now = ids.nowIso();
        const toTrim = placements.filter((p) => p.endDate === undefined || p.endDate > endDate);
        const items = toTrim.map((p) => trimPlacementItem(p.id, id, endDate, now));
        if (!alreadyEnded) items.push(endContractItem(id, endDate, now));

        try {
            for (let i = 0; i < items.length; i += TRANSACTION_SIZE) {
                await transactWrite(items.slice(i, i + TRANSACTION_SIZE));
            }
        } catch (err) {
            if (!isConditionalCheckFailed(err) || attempt >= MAX_ATTEMPTS) throw err;
            await sleep(100 * attempt);
            continue;
        }

        const ended = alreadyEnded ? contract : { ...contract, status: STATUS.ENDED, endDate, endedAt: now, updatedAt: now };
        const trimmed = new Set(toTrim.map((p) => p.id));
        const placementItems = placements.map((p) => (trimmed.has(p.id) ? { ...p, endDate, updatedAt: now } : p));
        return http.ok(await contractDetails(ended, client, placementItems));
    }
});

/** Transaction item: placement endDate = the contract's end date, if it still belongs and still needs it. */
function trimPlacementItem(placementId, contractId, endDate, now) {
    return {
        Update: {
            TableName: placementsTable(),
            Key: { id: placementId },
            UpdateExpression: 'SET #endDate = :endDate, #updatedAt = :now',
            ConditionExpression:
                '#entityType = :placement AND #contractId = :contractId AND #startDate <= :endDate' +
                ' AND (attribute_not_exists(#endDate) OR #endDate >= :endDate)',
            ExpressionAttributeNames: {
                '#entityType': 'entityType',
                '#contractId': 'contractId',
                '#startDate': 'startDate',
                '#endDate': 'endDate',
                '#updatedAt': 'updatedAt',
            },
            ExpressionAttributeValues: {
                ':placement': PLACEMENT,
                ':contractId': contractId,
                ':endDate': endDate,
                ':now': now,
            },
        },
    };
}

/** Transaction item: contract ACTIVE -> ENDED with endDate and endedAt. */
function endContractItem(contractId, endDate, now) {
    return {
        Update: {
            TableName: contractsTable(),
            Key: { id: contractId },
            UpdateExpression: 'SET #status = :ended, #endDate = :endDate, #endedAt = :now, #updatedAt = :now',
            ConditionExpression: '#entityType = :contract AND #status = :active',
            ExpressionAttributeNames: {
                '#entityType': 'entityType',
                '#status': 'status',
                '#endDate': 'endDate',
                '#endedAt': 'endedAt',
                '#updatedAt': 'updatedAt',
            },
            ExpressionAttributeValues: {
                ':contract': CONTRACT,
                ':active': STATUS.ACTIVE,
                ':ended': STATUS.ENDED,
                ':endDate': endDate,
                ':now': now,
            },
        },
    };
}
