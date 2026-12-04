'use strict';

const { handler, http, errors, ids, logger } = require('common');
const { generateDraft } = require('../utils/generate');
const { getActiveClients } = require('../utils/store');
const { generateMonthBody } = require('../validators/invoices');

/** Clients processed at the same time (each one is a few DynamoDB round trips). */
const CONCURRENCY = 5;
/**
 * No client is started after this many ms. The Lambda timeout is 28 s and API Gateway gives up at 29 s; the
 * margin lets the clients already started finish, so the caller always gets the summary instead of a 504.
 */
const START_BUDGET_MS = 20000;

const NOT_PROCESSED = {
    code: 'NOT_PROCESSED',
    message: 'Not reached in this run because of the time limit; run it again',
};
const CLIENT_ERROR = {
    code: 'INTERNAL_ERROR',
    message: 'Something went wrong for this client; run it again',
};

/** By client name, case-insensitive, then clientId (the clients list order: lower(companyName) + "#" + id). */
function byClientName(a, b) {
    const x = String(a.clientName || '').toLowerCase();
    const y = String(b.clientName || '').toLowerCase();
    if (x !== y) return x < y ? -1 : 1;
    return a.clientId < b.clientId ? -1 : a.clientId > b.clientId ? 1 : 0;
}

/**
 * POST /invoices/generate-month
 * Body { billingMonth: 'YYYY-MM' }.
 * 200 { billingMonth,
 *       created:             [{ clientId, clientName, invoiceId, currency, total, warnings }]
 *       skippedExisting:     [{ clientId, clientName, invoiceId, status: 'DRAFT' | 'ISSUED' }]
 *       skippedNoPlacements: [{ clientId, clientName }]
 *       failed:              [{ clientId, clientName, code, message }] }   (not in the planned contract)
 *     every list sorted by clientName (case-insensitive), then clientId.
 * 400 VALIDATION_FAILED   billingMonth missing / invalid
 *
 * Covers ACTIVE clients only (checked here with a consistent read; archived clients never appear in any list).
 * Per client it runs F-32's generateDraft with a new server-generated id: the slot guard SLOT#<clientId>#<month>
 * makes it create at most one non-cancelled invoice per client and month, so running it again (also after a
 * timeout or a 500, or two people at once) creates no duplicates and lists the drafts made earlier under
 * skippedExisting. One client's problem never fails the month: it is listed under failed (TOO_MANY_PLACEMENTS,
 * INTERNAL_ERROR, or NOT_PROCESSED for clients not started within the time budget) and the others go on.
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const startedAt = Date.now();
    const { billingMonth } = generateMonthBody(body);
    const clients = await getActiveClients();

    const result = { billingMonth, created: [], skippedExisting: [], skippedNoPlacements: [], failed: [] };

    async function processClient(client) {
        const who = { clientId: client.id, clientName: client.companyName };
        try {
            const { created, item } = await generateDraft({ id: ids.newId(), client, billingMonth });
            if (created) {
                result.created.push({
                    ...who,
                    invoiceId: item.id,
                    currency: item.currency,
                    total: item.total,
                    warnings: item.warnings || [],
                });
            } else {
                result.skippedExisting.push({ ...who, invoiceId: item.id, status: item.status });
            }
        } catch (err) {
            if (errors.isAppError(err) && err.code === 'NO_ACTIVE_PLACEMENTS') {
                result.skippedNoPlacements.push(who);
            } else if (errors.isAppError(err)) {
                result.failed.push({ ...who, code: err.code, message: err.message });
            } else {
                logger.error('generate-month: client failed', {
                    clientId: client.id,
                    billingMonth,
                    errorName: err && err.name,
                    error: err && err.message,
                    stack: err && err.stack,
                });
                result.failed.push({ ...who, ...CLIENT_ERROR });
            }
        }
    }

    // A small worker pool: at most CONCURRENCY clients in flight; no new client after the start budget.
    let next = 0;
    async function worker() {
        while (next < clients.length) {
            const client = clients[next];
            next += 1;
            if (Date.now() - startedAt > START_BUDGET_MS) {
                result.failed.push({ clientId: client.id, clientName: client.companyName, ...NOT_PROCESSED });
                continue;
            }
            await processClient(client);
        }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, clients.length) }, worker));

    for (const list of ['created', 'skippedExisting', 'skippedNoPlacements', 'failed']) result[list].sort(byClientName);
    logger.info('generate-month done', {
        billingMonth,
        clients: clients.length,
        created: result.created.length,
        skippedExisting: result.skippedExisting.length,
        skippedNoPlacements: result.skippedNoPlacements.length,
        failed: result.failed.length,
        ms: Date.now() - startedAt,
    });
    return http.ok(result);
});
