'use strict';

const { handler, http } = require('common');
const { deleteEntry } = require('../utils/store');
const { entryKey } = require('../validators/attendance');

/**
 * DELETE /attendance/entries/{placementId}/{date}
 * 204                                  the day becomes Unmarked; also when no entry existed, when the placement
 *                                      is unknown, or when the day is outside the placement's dates
 * 400 VALIDATION_FAILED                a {date} that is not a real YYYY-MM-DD
 * 404 PLACEMENT_NOT_FOUND              a {placementId} that is not a UUID
 *
 * Idempotent: one DeleteItem on attendance by its key; the placement is not read.
 */
module.exports.handler = handler.wrap(async ({ params }) => {
    const key = entryKey(params);
    await deleteEntry(key.placementId, key.date);
    return http.noContent();
});
