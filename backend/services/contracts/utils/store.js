'use strict';

/**
 * Reads shared by the contracts handlers: contracts and placements (own tables), clients
 * (P-04 table, read only) and employees (P-03 table, read only).
 */

const { errors, ids } = require('common');
const { doc, commands, batchGetAll, queryAll } = require('common/database');
const { CONTRACT, contractsTable, toContract } = require('../models/contract');
const {
    PLACEMENT,
    GUARD,
    BY_CONTRACT_INDEX,
    BY_EMPLOYEE_INDEX,
    placementsTable,
    employeeGuardId,
    toPlacement,
} = require('../models/placement');

const CLIENT = 'CLIENT';
const CLIENT_STATUS = { ACTIVE: 'ACTIVE', ARCHIVED: 'ARCHIVED' };
const EMPLOYEE = 'EMPLOYEE';
const EMPLOYEE_STATUS = { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' };

function clientsTable() {
    return process.env.CLIENTS_TABLE;
}

function employeesTable() {
    return process.env.EMPLOYEES_TABLE;
}

const contractNotFound = () => errors.notFound('CONTRACT_NOT_FOUND', 'Contract not found');

/** The lowercase {contractId} path parameter. A value that is not a UUID is 404 CONTRACT_NOT_FOUND (plan section 1.2). */
function pathContractId(params) {
    const value = params && params.contractId;
    if (!ids.isUuid(value)) throw contractNotFound();
    return value.toLowerCase();
}

const clientNotFound = () => errors.notFound('CLIENT_NOT_FOUND', 'Client not found');
const clientArchived = () => errors.conflict('CLIENT_ARCHIVED', 'This client is archived; restore it to add a contract');

/** The contract item with this id (consistent read), or null. */
async function getContract(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: contractsTable(), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === CONTRACT ? Item : null;
}

/** The contract item with this id (consistent read), or 404 CONTRACT_NOT_FOUND. */
async function requireContract(id) {
    const contract = await getContract(id);
    if (!contract) throw contractNotFound();
    return contract;
}

/** The client item with this id (consistent read), or null. */
async function getClient(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: clientsTable(), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === CLIENT ? Item : null;
}

/** The client item, which must exist (404 CLIENT_NOT_FOUND) and be ACTIVE (409 CLIENT_ARCHIVED). */
async function requireActiveClient(id) {
    const client = await getClient(id);
    if (!client) throw clientNotFound();
    if (client.status !== CLIENT_STATUS.ACTIVE) throw clientArchived();
    return client;
}

/**
 * The client items with these ids, as a Map id -> item (one BatchGetItem per 100 distinct ids,
 * UnprocessedKeys retried). Ids with no client item are absent from the Map.
 * Only the fields the Contract and Placement shapes need are read (companyName, billingCurrency).
 */
async function getClientsById(clientIds) {
    const items = await batchGetAll(
        clientsTable(),
        [...new Set(clientIds)].map((id) => ({ id })),
        {
            ProjectionExpression: '#id, #entityType, #companyName, #billingCurrency',
            ExpressionAttributeNames: {
                '#id': 'id',
                '#entityType': 'entityType',
                '#companyName': 'companyName',
                '#billingCurrency': 'billingCurrency',
            },
        }
    );
    return new Map(items.filter((item) => item.entityType === CLIENT).map((item) => [item.id, item]));
}

const employeeNotFound = () => errors.notFound('EMPLOYEE_NOT_FOUND', 'Employee not found');

/** The employee item with this id (consistent read), or null. */
async function getEmployee(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: employeesTable(), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === EMPLOYEE ? Item : null;
}

const placementNotFound = () => errors.notFound('PLACEMENT_NOT_FOUND', 'Placement not found');

/** The lowercase {placementId} path parameter. A value that is not a UUID is 404 PLACEMENT_NOT_FOUND (plan section 1.2). */
function pathPlacementId(params) {
    const value = params && params.placementId;
    if (!ids.isUuid(value)) throw placementNotFound();
    return value.toLowerCase();
}

/** The placement item with this id (consistent read), or null. */
async function getPlacement(id) {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: placementsTable(), Key: { id }, ConsistentRead: true })
    );
    return Item && Item.entityType === PLACEMENT ? Item : null;
}

/** The guard item of an employee on a contract (consistent read; models/placement.js), or null. */
async function getEmployeeGuard(contractId, employeeId) {
    const { Item } = await doc.send(
        new commands.GetCommand({
            TableName: placementsTable(),
            Key: { id: employeeGuardId(contractId, employeeId) },
            ConsistentRead: true,
        })
    );
    return Item && Item.entityType === GUARD ? Item : null;
}

/** The placement items with these ids (consistent BatchGetItem, UnprocessedKeys retried), in no particular order. */
async function getPlacementsById(placementIds) {
    if (placementIds.length === 0) return [];
    const items = await batchGetAll(
        placementsTable(),
        [...new Set(placementIds)].map((id) => ({ id })),
        { ConsistentRead: true }
    );
    return items.filter((item) => item.entityType === PLACEMENT);
}

/**
 * The employee items with these ids, as a Map id -> item (one BatchGetItem per 100 distinct ids,
 * UnprocessedKeys retried). Ids with no employee item are absent from the Map.
 * Only the fields the Placement shape needs are read (fullName, employeeCode).
 */
async function getEmployeesById(employeeIds) {
    const items = await batchGetAll(
        employeesTable(),
        [...new Set(employeeIds)].map((id) => ({ id })),
        {
            ProjectionExpression: '#id, #entityType, #fullName, #employeeCode',
            ExpressionAttributeNames: {
                '#id': 'id',
                '#entityType': 'entityType',
                '#fullName': 'fullName',
                '#employeeCode': 'employeeCode',
            },
        }
    );
    return new Map(items.filter((item) => item.entityType === EMPLOYEE).map((item) => [item.id, item]));
}

/** Every placement item of a contract, startDate newest first (Query byContract, all pages). */
function getContractPlacements(contractId) {
    return queryAll({
        TableName: placementsTable(),
        IndexName: BY_CONTRACT_INDEX,
        KeyConditionExpression: '#contractId = :contractId',
        FilterExpression: '#entityType = :placement',
        ExpressionAttributeNames: { '#contractId': 'contractId', '#entityType': 'entityType' },
        ExpressionAttributeValues: { ':contractId': contractId, ':placement': PLACEMENT },
        ScanIndexForward: false,
    });
}

/**
 * The contract items with these ids, as a Map id -> item (one BatchGetItem per 100 distinct ids,
 * UnprocessedKeys retried). Ids with no contract item are absent from the Map.
 * Only the field the Placement shape needs is read (reference).
 */
async function getContractsById(contractIds) {
    const items = await batchGetAll(
        contractsTable(),
        [...new Set(contractIds)].map((id) => ({ id })),
        {
            ProjectionExpression: '#id, #entityType, #reference',
            ExpressionAttributeNames: { '#id': 'id', '#entityType': 'entityType', '#reference': 'reference' },
        }
    );
    return new Map(items.filter((item) => item.entityType === CONTRACT).map((item) => [item.id, item]));
}

/**
 * Every placement item of an employee, on any contract, startDate newest first (Query byEmployee, all
 * pages). Guard items carry no employeeId, so they never appear in this index; the entityType filter
 * keeps the result to placements regardless.
 */
function getEmployeePlacements(employeeId) {
    return queryAll({
        TableName: placementsTable(),
        IndexName: BY_EMPLOYEE_INDEX,
        KeyConditionExpression: '#employeeId = :employeeId',
        FilterExpression: '#entityType = :placement',
        ExpressionAttributeNames: { '#employeeId': 'employeeId', '#entityType': 'entityType' },
        ExpressionAttributeValues: { ':employeeId': employeeId, ':placement': PLACEMENT },
        ScanIndexForward: false,
    });
}

/**
 * ContractDetails = Contract + { placements } from a contract item, its client item (or null) and its
 * placement items (kept in the given order). Employee names and codes come from one BatchGetItem.
 */
async function contractDetails(contract, client, placementItems) {
    const employees = placementItems.length > 0
        ? await getEmployeesById(placementItems.map((item) => item.employeeId))
        : new Map();
    const placements = placementItems.map((item) =>
        toPlacement(item, { contract, client, employee: employees.get(item.employeeId) || null })
    );
    return { ...toContract(contract, client), placements };
}

/**
 * Number of placements of a contract that are current on `today` ('YYYY-MM-DD'):
 * startDate <= today and (no endDate or endDate >= today). Query byContract with Select COUNT,
 * following LastEvaluatedKey so the count is complete.
 */
async function countCurrentPlacements(contractId, today) {
    let count = 0;
    let ExclusiveStartKey;
    do {
        const out = await doc.send(
            new commands.QueryCommand({
                TableName: placementsTable(),
                IndexName: BY_CONTRACT_INDEX,
                KeyConditionExpression: '#contractId = :contractId AND #startDate <= :today',
                FilterExpression: '#entityType = :placement AND (attribute_not_exists(#endDate) OR #endDate >= :today)',
                ExpressionAttributeNames: {
                    '#contractId': 'contractId',
                    '#startDate': 'startDate',
                    '#endDate': 'endDate',
                    '#entityType': 'entityType',
                },
                ExpressionAttributeValues: { ':contractId': contractId, ':today': today, ':placement': PLACEMENT },
                Select: 'COUNT',
                ...(ExclusiveStartKey ? { ExclusiveStartKey } : {}),
            })
        );
        count += out.Count || 0;
        ExclusiveStartKey = out.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return count;
}

module.exports = {
    EMPLOYEE_STATUS,
    clientsTable,
    employeesTable,
    clientNotFound,
    clientArchived,
    contractNotFound,
    pathContractId,
    getContract,
    requireContract,
    getClient,
    requireActiveClient,
    getClientsById,
    employeeNotFound,
    getEmployee,
    placementNotFound,
    pathPlacementId,
    getPlacement,
    getEmployeeGuard,
    getPlacementsById,
    getEmployeesById,
    getContractPlacements,
    getContractsById,
    getEmployeePlacements,
    contractDetails,
    countCurrentPlacements,
};
