'use strict';

const { handler, http } = require('common');
const { queryAll, queryPage } = require('common/database');
const {
    INVOICE,
    BY_MONTH_INDEX,
    BY_CLIENT_INDEX,
    SUMMARY_FIELDS,
    invoicesTable,
    toInvoiceSummary,
} = require('../models/invoice');
const { listQuery } = require('../validators/invoices');

/** By clientName (case-insensitive), then createdAt, then id. */
function byClientNameThenCreated(a, b) {
    const x = String(a.clientName || '').toLowerCase();
    const y = String(b.clientName || '').toLowerCase();
    if (x !== y) return x < y ? -1 : 1;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Query parameters on one index: key condition, entityType = INVOICE (a safety net: guard items carry no index
 * attributes), status unless ALL, and the summary projection (an invoice item can hold up to 350 lines).
 */
function queryParams({ indexName, keys, status, scanIndexForward = true }) {
    const names = { '#entityType': 'entityType' };
    const values = { ':invoice': INVOICE };
    const conditions = Object.entries(keys).map(([attr, value]) => {
        names[`#${attr}`] = attr;
        values[`:${attr}`] = value;
        return `#${attr} = :${attr}`;
    });
    const filters = ['#entityType = :invoice'];
    if (status !== 'ALL') {
        names['#status'] = 'status';
        values[':status'] = status;
        filters.push('#status = :status');
    }
    for (const field of SUMMARY_FIELDS) names[`#${field}`] = field;
    return {
        TableName: invoicesTable(),
        IndexName: indexName,
        KeyConditionExpression: conditions.join(' AND '),
        FilterExpression: filters.join(' AND '),
        ProjectionExpression: SUMMARY_FIELDS.map((field) => `#${field}`).join(', '),
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ScanIndexForward: scanIndexForward,
    };
}

/**
 * GET /invoices?month=YYYY-MM&clientId=uuid&status=DRAFT|ISSUED|CANCELLED|ALL
 *   month given: unpaged; every matching invoice of the month, sorted by clientName (case-insensitive), then
 *   createdAt. clientId and status optional (status default ALL). limit is checked but unused; nextToken ignored.
 *   Reads: Query byMonth (billingMonth = month), all pages; with clientId, Query byClient (clientId = c AND
 *   billingMonth = month) instead.
 * GET /invoices?clientId=uuid&status=...&limit=50&nextToken=...
 *   no month: paged (limit 1-100, default 50), newest billingMonth first. One Query byClient, descending.
 *   The status filter runs after Limit, so a page can hold fewer than `limit` items while nextToken is not null.
 * 200 { items: [InvoiceSummary, ...], nextToken: string | null }   (always null with month)
 * 400 VALIDATION_FAILED   neither month nor clientId, or a bad month, clientId, status, limit or nextToken
 *
 * InvoiceSummary: { id, clientId, clientName, billingMonth, status, invoiceNumber | null, issueDate | null,
 *   dueDate | null, currency, subtotal, taxAmount, total, warningCount, createdAt, updatedAt }; clientName and
 *   currency are the invoice's own (models/invoice.toInvoiceSummary), so no other table is read.
 * Index reads are eventually consistent: an invoice written a moment ago may take a moment to appear.
 */
module.exports.handler = handler.wrap(async ({ query }) => {
    const { month, clientId, status, limit, nextToken } = listQuery(query);

    if (month) {
        const params = clientId
            ? queryParams({ indexName: BY_CLIENT_INDEX, keys: { clientId, billingMonth: month }, status })
            : queryParams({ indexName: BY_MONTH_INDEX, keys: { billingMonth: month }, status });
        const items = (await queryAll(params)).map(toInvoiceSummary).sort(byClientNameThenCreated);
        return http.ok({ items, nextToken: null });
    }

    const page = await queryPage(
        queryParams({ indexName: BY_CLIENT_INDEX, keys: { clientId }, status, scanIndexForward: false }),
        { limit, nextToken }
    );
    return http.ok({ items: page.items.map(toInvoiceSummary), nextToken: page.nextToken });
});
