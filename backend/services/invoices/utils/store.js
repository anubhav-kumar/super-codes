'use strict';

/**
 * DynamoDB reads and writes shared by the invoices handlers: invoices (own table), clients (P-04),
 * placements and contracts (P-06), employees (P-03), attendance (P-07) and agency (P-02), the others read only.
 */

const { doc, commands, batchGetAll, queryAll } = require('common/database');
const { INVOICE, invoicesTable, slotId } = require('../models/invoice');

// Entity types and indexes of the tables owned by other services (backend plan sections 3.3 to 3.9).
const CLIENT = 'CLIENT';
const CLIENT_LIST_PK = 'CLIENT';
const CLIENT_ACTIVE = 'ACTIVE';
const CLIENTS_BY_NAME_INDEX = 'byName';
const CONTRACT = 'CONTRACT';
const EMPLOYEE = 'EMPLOYEE';
const PLACEMENT = 'PLACEMENT';
const ATTENDANCE = 'ATTENDANCE';
const AGENCY_PROFILE_ID = 'PROFILE';
const PLACEMENTS_BY_CLIENT_INDEX = 'byClient';
const ATTENDANCE_BY_CLIENT_MONTH_INDEX = 'byClientMonth';

const table = (name) => process.env[name];

/** The invoice item with this id (consistent read), or null. Guard items are ignored. */
async function getInvoice(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: invoicesTable(), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === INVOICE ? Item : null;
}

/** invoiceId held by the slot guard of a client and month (consistent read), or null when there is none. */
async function getSlotInvoiceId(clientId, billingMonth) {
    const { Item } = await doc.send(
        new commands.GetCommand({
            TableName: invoicesTable(),
            Key: { id: slotId(clientId, billingMonth) },
            ConsistentRead: true,
        })
    );
    return Item && Item.invoiceId ? Item.invoiceId : null;
}

/** The client item with this id (consistent read), or null. */
async function getClient(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: table('CLIENTS_TABLE'), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === CLIENT ? Item : null;
}

/**
 * Every ACTIVE client item (F-33). The ids come from Query byName (listPk = "CLIENT", all pages, filtered on
 * status ACTIVE); the items are then read again with a consistent BatchGetItem and their status checked once
 * more, because the index is eventually consistent: a client archived a moment ago is skipped, and the draft
 * uses the client's latest currency and tax settings (as F-32's consistent GetItem does).
 */
async function getActiveClients() {
    const listed = await queryAll({
        TableName: table('CLIENTS_TABLE'),
        IndexName: CLIENTS_BY_NAME_INDEX,
        KeyConditionExpression: '#listPk = :listPk',
        FilterExpression: '#status = :active AND #entityType = :client',
        ProjectionExpression: '#id',
        ExpressionAttributeNames: { '#listPk': 'listPk', '#status': 'status', '#entityType': 'entityType', '#id': 'id' },
        ExpressionAttributeValues: { ':listPk': CLIENT_LIST_PK, ':active': CLIENT_ACTIVE, ':client': CLIENT },
    });
    if (listed.length === 0) return [];
    const items = await batchGetAll(
        table('CLIENTS_TABLE'),
        listed.map((item) => ({ id: item.id })),
        { ConsistentRead: true }
    );
    return items.filter((item) => item.entityType === CLIENT && item.status === CLIENT_ACTIVE);
}

/**
 * The agency profile item, or null when nothing has been stored yet.
 * consistent: a strongly consistent read (F-37 issue: the next invoice number and the details copied at issue).
 */
async function getAgencyProfile({ consistent = false } = {}) {
    const { Item } = await doc.send(
        new commands.GetCommand({
            TableName: table('AGENCY_TABLE'),
            Key: { id: AGENCY_PROFILE_ID },
            ...(consistent ? { ConsistentRead: true } : {}),
        })
    );
    return Item || null;
}

/**
 * TransactWriteItems Update of the agency's next invoice number (F-37): n -> n + 1, only while it is still n
 * (the value the issue read). The agency service owns the table; this is the only attribute invoices writes
 * there, with updatedAt (backend plan 3.3).
 */
function agencyNextNumberUpdate(readNumber, now) {
    return {
        Update: {
            TableName: table('AGENCY_TABLE'),
            Key: { id: AGENCY_PROFILE_ID },
            UpdateExpression: 'SET #next = :next, #updatedAt = :now',
            ConditionExpression: '#next = :read',
            ExpressionAttributeNames: { '#next': 'nextInvoiceNumber', '#updatedAt': 'updatedAt' },
            ExpressionAttributeValues: { ':read': readNumber, ':next': readNumber + 1, ':now': now },
        },
    };
}

/**
 * TransactWriteItems Delete of the slot guard SLOT#<clientId>#<month> of an invoice (F-38 cancel and draft delete),
 * so a new draft can be generated for that client and month. Only while it still points to this invoice; a slot
 * that is already gone is fine (deleting a missing item is a no-op). The NUMBER# guard is never touched.
 */
function slotRelease(invoice) {
    return {
        Delete: {
            TableName: invoicesTable(),
            Key: { id: slotId(invoice.clientId, invoice.billingMonth) },
            ConditionExpression: 'attribute_not_exists(#id) OR #invoiceId = :invoiceId',
            ExpressionAttributeNames: { '#id': 'id', '#invoiceId': 'invoiceId' },
            ExpressionAttributeValues: { ':invoiceId': invoice.id },
        },
    };
}

/**
 * Every placement item of a client active at any time in the month: Query byClient clientId = :c AND
 * startDate <= :monthEnd, filtered on endDate absent or >= :monthStart (all pages). Guard items of the
 * placements table carry no clientId, so they never appear in the index; the entityType filter is a safety net.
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

/** Every attendance entry of a client in a month (Query byClientMonth, all pages): { placementId, date, status }. */
function getClientMonthEntries(clientId, billingMonth) {
    return queryAll({
        TableName: table('ATTENDANCE_TABLE'),
        IndexName: ATTENDANCE_BY_CLIENT_MONTH_INDEX,
        KeyConditionExpression: '#clientMonth = :clientMonth',
        FilterExpression: '#entityType = :attendance',
        ProjectionExpression: '#placementId, #date, #status',
        ExpressionAttributeNames: {
            '#clientMonth': 'clientMonth',
            '#entityType': 'entityType',
            '#placementId': 'placementId',
            '#date': 'date',
            '#status': 'status',
        },
        ExpressionAttributeValues: { ':clientMonth': `${clientId}#${billingMonth}`, ':attendance': ATTENDANCE },
    });
}

module.exports = {
    getInvoice,
    getSlotInvoiceId,
    getClient,
    getActiveClients,
    getAgencyProfile,
    agencyNextNumberUpdate,
    slotRelease,
    getClientPlacementsInRange,
    getContractsById,
    getEmployeesById,
    getClientMonthEntries,
};
