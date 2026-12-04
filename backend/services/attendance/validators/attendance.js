'use strict';

/**
 * Request rules for attendance.
 * sheetQuery: the query string of GET /attendance/sheet (F-28).
 * entryKey: the {placementId}/{date} path of PUT and DELETE /attendance/entries (F-28).
 * entryFields: the body of PUT /attendance/entries/{placementId}/{date} (F-28; F-29 batch entries reuse it).
 */

const { errors, ids } = require('common');
const { validate, string, uuid, date, month, enumOf } = require('common/validate');
const { STATUSES, NOTE_MAX } = require('../models/entry');

const placementNotFound = () => errors.notFound('PLACEMENT_NOT_FOUND', 'Placement not found');

const entryFields = {
    status: enumOf(STATUSES),
    note: string({ max: NOTE_MAX, optional: true }),
};

/** { clientId (lowercase), month } or 400 VALIDATION_FAILED. Other query parameters are ignored. */
function sheetQuery(query) {
    return validate(query, { clientId: uuid(), month: month() });
}

/**
 * { placementId (lowercase), date } from the path. A placementId that is not a UUID is
 * 404 PLACEMENT_NOT_FOUND (plan section 1.2); a date that is not a real YYYY-MM-DD is 400 VALIDATION_FAILED.
 */
function entryKey(params) {
    const placementId = params && params.placementId;
    if (!ids.isUuid(placementId)) throw placementNotFound();
    const { date: day } = validate({ date: params.date }, { date: date() });
    return { placementId: placementId.toLowerCase(), date: day };
}

/** { status, note (null when absent or blank) } or 400 VALIDATION_FAILED. */
function entryBody(body) {
    return validate(body, entryFields);
}

module.exports = { placementNotFound, entryFields, sheetQuery, entryKey, entryBody };
