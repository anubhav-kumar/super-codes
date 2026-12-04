'use strict';

const { handler, http, errors } = require('common');
const { validate, enumOf, pageParams } = require('common/validate');
const { doc, commands, encodeToken, decodeToken } = require('common/database');
const { LIST_PK, STATUS, employeesTable } = require('../models/employee');

const ALL = 'ALL';
const BY_NAME = 'byName';
// Query rounds per request when a status filter leaves pages short; the rest comes with nextToken.
const MAX_ROUNDS = 10;

// Only the EmployeeSummary fields are read: bank and contact details never leave the table here.
const SUMMARY_FIELDS = ['id', 'fullName', 'employeeCode', 'jobTitle', 'countryOfWork', 'status'];
const NAMES = Object.fromEntries(SUMMARY_FIELDS.map((field) => [`#${field}`, field]));
const PROJECTION = Object.keys(NAMES).join(', ');

const invalidToken = () => errors.validationFailed([{ field: 'nextToken', message: 'is not valid' }]);

/** nextToken -> ExclusiveStartKey of the byName index; anything else is 400 VALIDATION_FAILED. */
function startKeyOf(nextToken) {
    const key = decodeToken(nextToken);
    if (!key) return undefined;
    const keys = Object.keys(key).sort().join(',');
    const valid =
        keys === 'id,listPk,nameSort' &&
        key.listPk === LIST_PK &&
        typeof key.id === 'string' &&
        typeof key.nameSort === 'string';
    if (!valid) throw invalidToken();
    return key;
}

const toSummary = (item) => ({
    id: item.id,
    fullName: item.fullName,
    employeeCode: item.employeeCode,
    jobTitle: item.jobTitle,
    countryOfWork: item.countryOfWork,
    status: item.status,
});

/**
 * GET /employees?status=ACTIVE|INACTIVE|ALL&limit=100&nextToken=...
 * status optional, default ACTIVE. limit 1-500, default 100.
 * 200 { items: [EmployeeSummary, ...], nextToken: string | null }   sorted by fullName case-insensitively
 * 400 VALIDATION_FAILED   bad status, limit or nextToken
 *
 * Query of GSI byName (listPk = EMPLOYEE, nameSort = lower(fullName)#id), so guards never appear.
 * The status filter is applied after reading, so the handler keeps querying from where the last
 * round stopped until it has `limit` items, the index is exhausted or MAX_ROUNDS is reached. A page
 * may therefore hold fewer than `limit` items (even none) while nextToken is not null.
 * GSI reads are eventually consistent: an employee saved a moment ago may be missing for a second.
 */
module.exports.handler = handler.wrap(async ({ query }) => {
    const { status } = validate(query, { status: enumOf([STATUS.ACTIVE, STATUS.INACTIVE, ALL], { optional: true }) });
    const { limit, nextToken } = pageParams(query, { defaultLimit: 100, maxLimit: 500 });
    const wanted = status || STATUS.ACTIVE;

    const params = {
        TableName: employeesTable(),
        IndexName: BY_NAME,
        KeyConditionExpression: 'listPk = :listPk',
        ProjectionExpression: PROJECTION,
        ExpressionAttributeNames: { ...NAMES },
        ExpressionAttributeValues: { ':listPk': LIST_PK },
    };
    if (wanted !== ALL) {
        params.FilterExpression = '#status = :status';
        params.ExpressionAttributeValues[':status'] = wanted;
    }

    const items = [];
    let startKey = startKeyOf(nextToken);
    let rounds = 0;
    do {
        const out = await doc.send(
            new commands.QueryCommand({
                ...params,
                Limit: limit - items.length,
                ...(startKey ? { ExclusiveStartKey: startKey } : {}),
            })
        );
        items.push(...(out.Items || []));
        startKey = out.LastEvaluatedKey;
        rounds += 1;
    } while (startKey && items.length < limit && rounds < MAX_ROUNDS);

    return http.ok(
        { items: items.map(toSummary), nextToken: encodeToken(startKey) },
        { 'Cache-Control': 'no-store' }
    );
});
