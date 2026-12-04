'use strict';

const { handler, http, errors } = require('common');
const { toEntry } = require('../models/entry');
const { getPlacement, isInsidePlacement, writeEntry } = require('../utils/store');
const { placementNotFound, entryKey, entryBody } = require('../validators/attendance');

/**
 * PUT /attendance/entries/{placementId}/{date}
 * Body { status: PRESENT | HALF_DAY | ABSENT | PAID_LEAVE | UNPAID_LEAVE | HOLIDAY | WEEKLY_OFF, note?: <= 200 }.
 * 200 AttendanceEntry                  created or replaced (last write wins); createdAt kept on replace;
 *                                      the note is cleared when omitted, null or blank
 * 400 VALIDATION_FAILED                bad status, note, or a {date} that is not a real YYYY-MM-DD
 * 404 PLACEMENT_NOT_FOUND              unknown placement, or a {placementId} that is not a UUID
 * 409 DATE_OUTSIDE_PLACEMENT           the date is before the placement's startDate or after its endDate
 *
 * Idempotent: the entry's key is placementId + date, so a replayed request writes the same item again.
 * Reads: GetItem on placements (consistent). Write: one UpdateItem on attendance.
 */
module.exports.handler = handler.wrap(async ({ params, body }) => {
    const key = entryKey(params);
    const input = entryBody(body);

    const placement = await getPlacement(key.placementId);
    if (!placement) throw placementNotFound();
    if (!isInsidePlacement(placement, key.date)) {
        throw errors.conflict('DATE_OUTSIDE_PLACEMENT', "This day is outside the placement's dates");
    }

    const item = await writeEntry(placement, key.date, input);
    return http.ok(toEntry(item));
});
