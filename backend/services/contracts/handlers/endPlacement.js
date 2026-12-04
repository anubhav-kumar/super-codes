'use strict';

const { handler, http } = require('common');
const { validate, date } = require('common/validate');
const { validationFailed } = require('common/errors');
const { pathPlacementId } = require('../utils/store');
const { editPlacement } = require('../utils/placementWrites');

/**
 * POST /contracts/placements/{placementId}/end
 * Body { endDate: 'YYYY-MM-DD' } (on or after the placement's startDate; the frontend defaults it to today).
 * Sets the placement's endDate; every other field is kept. A later date than the current endDate is
 * accepted too (it must still fit the contract and not overlap). Allowed on ACTIVE and ENDED contracts.
 * 200 Placement
 * 400 VALIDATION_FAILED                endDate missing / not a date / before the placement's startDate
 * 404 PLACEMENT_NOT_FOUND              unknown id, or a path id that is not a UUID (checked before the body)
 * 409 PLACEMENT_OUTSIDE_CONTRACT       endDate after the contract's endDate
 * 409 PLACEMENT_OVERLAP                only when the new endDate is later than the current one and reaches
 *                                      another placement of the same employee on this contract;
 *                                      details: [{ field: 'placements', message: <placementId> }, ...]
 * Reads, checks and the race-free write: editPlacement (utils/placementWrites.js).
 */
module.exports.handler = handler.wrap(async ({ params, body }) => {
    const placementId = pathPlacementId(params);
    const { endDate } = validate(body, { endDate: date() });

    const placement = await editPlacement(placementId, (stored) => {
        if (endDate < stored.startDate) {
            throw validationFailed([{ field: 'endDate', message: "must be on or after the placement's startDate" }]);
        }
        return {
            role: stored.role,
            rateType: stored.rateType,
            rateAmount: stored.rateAmount,
            startDate: stored.startDate,
            endDate,
        };
    });
    return http.ok(placement);
});
