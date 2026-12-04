'use strict';

const { handler, http } = require('common');
const { toEntry } = require('../models/entry');
const { getPlacementsById, isInsidePlacement, writeEntry } = require('../utils/store');
const { batchBody } = require('../validators/attendance');

// Backend plan section 5, P-07: at most 10 writes in flight.
const PARALLEL_WRITES = 10;

/**
 * Runs `work(item)` for every item with at most `limit` calls in flight and returns the results in item order.
 * After a failure no new call starts; the calls in flight finish, then the first error is thrown.
 */
async function mapLimit(items, limit, work) {
    const results = new Array(items.length);
    let next = 0;
    let failure = null;
    const worker = async () => {
        while (!failure && next < items.length) {
            const i = next;
            next += 1;
            try {
                results[i] = await work(items[i]);
            } catch (err) {
                if (!failure) failure = err;
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    if (failure) throw failure;
    return results;
}

/**
 * POST /attendance/entries/batch                   (F-29 Bulk mark remaining days as Present; F-30 uses OVERWRITE)
 * Body { mode: FILL_UNMARKED | OVERWRITE,
 *        entries: [{ placementId, date, status, note? }, ...] }   1-1000 entries, no duplicate placementId + date
 * 200 { written: [AttendanceEntry, ...],
 *       skipped: [{ placementId, date, reason: ALREADY_MARKED | OUTSIDE_PLACEMENT | PLACEMENT_NOT_FOUND }, ...] }
 *     both lists in request order
 * 400 VALIDATION_FAILED                malformed entry, bad mode, 0 or more than 1000 entries, duplicates;
 *                                      nothing is written
 *
 * FILL_UNMARKED: one UpdateItem per entry with the condition attribute_not_exists(placementId). DynamoDB checks
 *   it at write time, so an entry that exists then (any status, Holiday included) is never changed: it is
 *   skipped as ALREADY_MARKED. No read-then-write race, no blind BatchWriteItem.
 * OVERWRITE: one UpdateItem per entry, the same upsert as PUT /attendance/entries/{placementId}/{date}.
 * Entries of unknown placements or outside their placement's dates are skipped, not failed.
 * Which days to send (working days, not weekly off, up to the chosen date) is decided by the frontend.
 *
 * Idempotent, safe for outbox replay: keys are natural (placementId + date). A replayed FILL_UNMARKED writes
 * nothing new (its days are now ALREADY_MARKED); a replayed OVERWRITE writes the same items again.
 * If a write fails (500), the writes already made stay; sending the same request again completes it.
 *
 * Reads: BatchGetItem on placements (distinct ids, consistent). Writes: UpdateItem on attendance,
 * at most 10 in parallel.
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const { mode, entries } = batchBody(body);
    const onlyIfUnmarked = mode === 'FILL_UNMARKED';

    const placements = await getPlacementsById(entries.map((e) => e.placementId));

    const outcomes = await mapLimit(entries, PARALLEL_WRITES, async (e) => {
        const placement = placements.get(e.placementId);
        if (!placement) return { skipped: 'PLACEMENT_NOT_FOUND' };
        if (!isInsidePlacement(placement, e.date)) return { skipped: 'OUTSIDE_PLACEMENT' };
        const item = await writeEntry(placement, e.date, { status: e.status, note: e.note }, { onlyIfUnmarked });
        return item ? { written: item } : { skipped: 'ALREADY_MARKED' };
    });

    const written = [];
    const skipped = [];
    outcomes.forEach((outcome, i) => {
        if (outcome.written) {
            written.push(toEntry(outcome.written));
        } else {
            skipped.push({ placementId: entries[i].placementId, date: entries[i].date, reason: outcome.skipped });
        }
    });

    return http.ok({ written, skipped });
});
