'use strict';

/**
 * Reads and writes shared by the attendance handlers: attendance (own table), placements and contracts
 * (P-06 tables, read only), employees (P-03, read only) and clients (P-04, read only).
 */

const { ids } = require('common');
const { doc, commands, batchGetAll, queryAll } = require('common/database');
const {
    ATTENDANCE,
    BY_CLIENT_MONTH_INDEX,
    attendanceTable,
    monthOf,
    clientMonth,
    employeeMonth,
} = require('../models/entry');

// Entity types and index of the tables owned by other services (backend plan sections 3.4 to 3.8).
const CLIENT = 'CLIENT';
const CONTRACT = 'CONTRACT';
const EMPLOYEE = 'EMPLOYEE';
const PLACEMENT = 'PLACEMENT';
const PLACEMENTS_BY_CLIENT_INDEX = 'byClient';
const OPEN_END = '9999-12-31';

const table = (name) => process.env[name];

/** True when `date` lies within the placement's dates (no endDate = open-ended). */
function isInsidePlacement(placement, date) {
    return placement.startDate <= date && date <= (placement.endDate || OPEN_END);
}

/** The client item with this id (consistent read), or null. */
async function getClient(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: table('CLIENTS_TABLE'), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === CLIENT ? Item : null;
}

/** The placement item with this id (consistent read), or null. Guard items of the placements table are ignored. */
async function getPlacement(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: table('PLACEMENTS_TABLE'), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === PLACEMENT ? Item : null;
}

/**
 * Every placement item of a client active at any time between monthStart and monthEnd:
 * Query byClient clientId = :c AND startDate <= :monthEnd, filtered on endDate absent or >= :monthStart
 * (all pages). Guard items carry no clientId and never appear in the index; the entityType filter keeps
 * the result to placements regardless.
 */
function getClientPlacementsInRange(clientId, monthStart, monthEnd) {
    return queryAll({
        TableName: table('PLACEMENTS_TABLE'),
        IndexName: PLACEMENTS_BY_CLIENT_INDEX,
        KeyConditionExpression: '#clientId = :clientId AND #startDate <= :monthEnd',
        FilterExpression: '#entityType = :placement AND (attribute_not_exists(#endDate) OR #endDate >= :monthStart)',
        ExpressionAttributeNames: {
            '#clientId': 'clientId',
            '#startDate': 'startDate',
            '#endDate': 'endDate',
            '#entityType': 'entityType',
        },
        ExpressionAttributeValues: {
            ':clientId': clientId,
            ':monthStart': monthStart,
            ':monthEnd': monthEnd,
            ':placement': PLACEMENT,
        },
    });
}

/** BatchGetItem of the given ids with a projection, as a Map id -> item of the expected entityType. */
async function getById(tableName, entityType, itemIds, fields) {
    if (itemIds.length === 0) return new Map();
    const names = {};
    for (const field of ['id', 'entityType', ...fields]) names[`#${field}`] = field;
    const items = await batchGetAll(
        tableName,
        [...new Set(itemIds)].map((id) => ({ id })),
        { ProjectionExpression: Object.keys(names).join(', '), ExpressionAttributeNames: names }
    );
    return new Map(items.filter((item) => item.entityType === entityType).map((item) => [item.id, item]));
}

/** Contract items (reference, weeklyOffDays) by id. */
function getContractsById(contractIds) {
    return getById(table('CONTRACTS_TABLE'), CONTRACT, contractIds, ['reference', 'weeklyOffDays']);
}

/** Employee items (fullName, employeeCode) by id. */
function getEmployeesById(employeeIds) {
    return getById(table('EMPLOYEES_TABLE'), EMPLOYEE, employeeIds, ['fullName', 'employeeCode']);
}

/** Every entry item of a client in a month (Query byClientMonth, all pages), date ascending. */
function getClientMonthEntries(clientId, month) {
    return queryAll({
        TableName: attendanceTable(),
        IndexName: BY_CLIENT_MONTH_INDEX,
        KeyConditionExpression: '#clientMonth = :clientMonth',
        FilterExpression: '#entityType = :attendance',
        ExpressionAttributeNames: { '#clientMonth': 'clientMonth', '#entityType': 'entityType' },
        ExpressionAttributeValues: { ':clientMonth': clientMonth(clientId, month), ':attendance': ATTENDANCE },
    });
}

/**
 * Creates or replaces the entry of a placement on a date with one UpdateItem (last write wins) and returns
 * the stored item. Sets status, the placement's employeeId / clientId / contractId, clientMonth,
 * employeeMonth and updatedAt; keeps createdAt on replace; sets the note, or removes it when null.
 * The caller has checked that the date lies within the placement's dates.
 */
async function writeEntry(placement, date, { status, note }) {
    const now = ids.nowIso();
    const month = monthOf(date);
    const names = {
        '#entityType': 'entityType',
        '#status': 'status',
        '#employeeId': 'employeeId',
        '#clientId': 'clientId',
        '#contractId': 'contractId',
        '#clientMonth': 'clientMonth',
        '#employeeMonth': 'employeeMonth',
        '#createdAt': 'createdAt',
        '#updatedAt': 'updatedAt',
        '#note': 'note',
    };
    const values = {
        ':entityType': ATTENDANCE,
        ':status': status,
        ':employeeId': placement.employeeId,
        ':clientId': placement.clientId,
        ':contractId': placement.contractId,
        ':clientMonth': clientMonth(placement.clientId, month),
        ':employeeMonth': employeeMonth(placement.employeeId, month),
        ':now': now,
    };
    const set = [
        '#entityType = :entityType',
        '#status = :status',
        '#employeeId = :employeeId',
        '#clientId = :clientId',
        '#contractId = :contractId',
        '#clientMonth = :clientMonth',
        '#employeeMonth = :employeeMonth',
        '#updatedAt = :now',
        '#createdAt = if_not_exists(#createdAt, :now)',
    ];
    let update;
    if (note !== null && note !== undefined) {
        set.push('#note = :note');
        values[':note'] = note;
        update = `SET ${set.join(', ')}`;
    } else {
        update = `SET ${set.join(', ')} REMOVE #note`;
    }

    const { Attributes } = await doc.send(
        new commands.UpdateCommand({
            TableName: attendanceTable(),
            Key: { placementId: placement.id, date },
            UpdateExpression: update,
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
            ReturnValues: 'ALL_NEW',
        })
    );
    return Attributes;
}

/** Removes the entry of a placement on a date. No error when there is none. */
async function deleteEntry(placementId, date) {
    await doc.send(
        new commands.DeleteCommand({ TableName: attendanceTable(), Key: { placementId, date } })
    );
}

module.exports = {
    isInsidePlacement,
    getClient,
    getPlacement,
    getClientPlacementsInRange,
    getContractsById,
    getEmployeesById,
    getClientMonthEntries,
    writeEntry,
    deleteEntry,
};
