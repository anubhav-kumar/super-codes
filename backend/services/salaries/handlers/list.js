'use strict';

const { handler, http } = require('common');
const { validate, uuid } = require('common/validate');
const { queryAll } = require('common/database');
const { salariesTable, toSalary } = require('../models/salary');

const BY_EMPLOYEE = 'byEmployee';

// Salaries are personal data: never cached by browsers or proxies.
const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * GET /salaries?employeeId=uuid                         (unpaged)
 * 200 { items: [Salary, ...], nextToken: null }         newest effectiveFrom first; empty for an unknown employee
 * 400 VALIDATION_FAILED                                 employeeId missing or not a uuid
 *
 * Query of GSI byEmployee (employeeId, effectiveFrom), descending. Guard items carry no employeeId,
 * so only salary items are read. "Current" and "Upcoming" are worked out by the frontend from the
 * device's today (API contract, F-19). GSI reads are eventually consistent: an entry saved a moment
 * ago may be missing for a second.
 */
module.exports.handler = handler.wrap(async ({ query }) => {
    const { employeeId } = validate(query, { employeeId: uuid() });

    const items = await queryAll({
        TableName: salariesTable(),
        IndexName: BY_EMPLOYEE,
        KeyConditionExpression: 'employeeId = :employeeId',
        ExpressionAttributeValues: { ':employeeId': employeeId },
        ScanIndexForward: false,
    });

    return http.ok({ items: items.map(toSalary), nextToken: null }, NO_STORE);
});
