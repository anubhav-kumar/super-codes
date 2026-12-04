'use strict';

const { handler, http, ids } = require('common');
const { doc, commands, isConditionalCheckFailed } = require('common/database');
const { conflict, validationFailed } = require('common/errors');
const { CONTRACT, STATUS, OPTIONAL_EDITABLE_FIELDS, contractsTable, editableAttributes, toContract } = require('../models/contract');
const { pathContractId, requireContract, getClient, getContractPlacements } = require('../utils/store');
const { contractFields, validateContract } = require('../validators/contracts');

const MAX_ATTEMPTS = 3;

/**
 * PUT /contracts/{contractId}
 * Body { reference, startDate, endDate?, weeklyOffDays?, notes? }: the editable fields of POST /contracts,
 * same rules, full replace. clientId (and any other field) in the body is ignored: the client cannot change.
 * weeklyOffDays left out or null becomes the default SAT, SUN (as on create); endDate / notes left out,
 * null or blank are cleared. Allowed on ACTIVE and ENDED contracts; status and endedAt are not changed.
 * 200 Contract
 * 400 VALIDATION_FAILED            includes endDate before startDate, and endDate cleared on an ENDED contract
 * 404 CONTRACT_NOT_FOUND           unknown id, or an id that is not a UUID (checked before the body)
 * 409 PLACEMENT_OUTSIDE_CONTRACT   a placement would fall outside the new dates: it starts before the new
 *                                  startDate, or the new endDate is set and the placement has no endDate or
 *                                  a later one. details: [{ field: 'placements', message: <placementId> }, ...]
 *
 * Reads the contract (consistent GetItem) and its placements (Query byContract), then one conditional
 * UpdateItem (entityType = CONTRACT and status unchanged since the read) returning ALL_NEW. If the contract
 * was ended in between, the checks run again on the fresh item (at most 3 attempts).
 * Placements written in the last moment may be missing from the byContract GSI (eventually consistent);
 * like F-25's overlap check, this check is read-then-write.
 */
module.exports.handler = handler.wrap(async ({ params, body }) => {
    const id = pathContractId(params);
    const input = validateContract(body, contractFields);

    for (let attempt = 1; ; attempt += 1) {
        const contract = await requireContract(id);
        if (contract.status === STATUS.ENDED && input.endDate === null) {
            throw validationFailed([{ field: 'endDate', message: 'is required for an ended contract' }]);
        }

        const placements = await getContractPlacements(id);
        const outside = placements.filter(
            (p) =>
                p.startDate < input.startDate ||
                (input.endDate !== null && (p.endDate === undefined || p.endDate > input.endDate))
        );
        if (outside.length > 0) {
            throw conflict(
                'PLACEMENT_OUTSIDE_CONTRACT',
                'Some placements would fall outside the new contract dates; change or end them first',
                outside.map((p) => ({ field: 'placements', message: p.id }))
            );
        }

        try {
            const updated = await updateContract(id, input, contract.status);
            return http.ok(toContract(updated, await getClient(updated.clientId)));
        } catch (err) {
            if (!isConditionalCheckFailed(err)) throw err;
            if (attempt >= MAX_ATTEMPTS) throw err;
            // The contract was ended after the read: check again on the fresh item.
        }
    }
});

/** One conditional UpdateItem: SET the given fields and updatedAt, REMOVE cleared optional fields. */
async function updateContract(id, input, readStatus) {
    const set = { ...editableAttributes(input), updatedAt: ids.nowIso() };
    const remove = OPTIONAL_EDITABLE_FIELDS.filter((field) => !(field in set));

    const names = { '#entityType': 'entityType', '#status': 'status' };
    const values = { ':contract': CONTRACT, ':readStatus': readStatus };
    const setParts = Object.keys(set).map((field) => {
        names[`#${field}`] = field;
        values[`:${field}`] = set[field];
        return `#${field} = :${field}`;
    });
    const removeParts = remove.map((field) => {
        names[`#${field}`] = field;
        return `#${field}`;
    });

    let UpdateExpression = `SET ${setParts.join(', ')}`;
    if (removeParts.length > 0) UpdateExpression += ` REMOVE ${removeParts.join(', ')}`;

    const { Attributes } = await doc.send(
        new commands.UpdateCommand({
            TableName: contractsTable(),
            Key: { id },
            UpdateExpression,
            ConditionExpression: '#entityType = :contract AND #status = :readStatus',
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
            ReturnValues: 'ALL_NEW',
        })
    );
    return Attributes;
}
