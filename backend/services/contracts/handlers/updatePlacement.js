'use strict';

const { handler, http } = require('common');
const { pathPlacementId } = require('../utils/store');
const { editPlacement } = require('../utils/placementWrites');
const { validateDateRange } = require('../validators/contracts');
const { placementFields } = require('../validators/placements');

/**
 * PUT /contracts/placements/{placementId}
 * Body { role, rateType: DAILY | MONTHLY, rateAmount, startDate, endDate | null }: the editable fields of
 * POST /contracts/{contractId}/placements, same rules, full replace. employeeId, contractId, clientId (and
 * any other field) in the body are ignored: the employee and the contract cannot change.
 * endDate left out, null or blank: the contract's endDate, or open-ended on an open-ended contract.
 * Allowed on ACTIVE and ENDED contracts (corrections), with the same date checks.
 * 200 Placement
 * 400 VALIDATION_FAILED                includes endDate before startDate
 * 404 PLACEMENT_NOT_FOUND              unknown id, or a path id that is not a UUID (checked before the body)
 * 409 PLACEMENT_OUTSIDE_CONTRACT       starts before the contract, or ends (or starts) after the contract's end
 * 409 PLACEMENT_OVERLAP                another placement of the same employee on this contract overlaps;
 *                                      details: [{ field: 'placements', message: <placementId> }, ...]
 * Reads, checks and the race-free write: editPlacement (utils/placementWrites.js).
 */
module.exports.handler = handler.wrap(async ({ params, body }) => {
    const placementId = pathPlacementId(params);
    const input = validateDateRange(body, placementFields);
    return http.ok(await editPlacement(placementId, () => input));
});
