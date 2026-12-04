'use strict';

const { handler, http, ids } = require('common');
const { validate } = require('common/validate');
const { doc, commands } = require('common/database');
const { toProfile, profileUpdate } = require('../models/profile');
const { profileBody } = require('../validators/profile');

/**
 * PUT /agency/profile
 * Body: every editable field (full replace; optional fields left out are cleared). See validators/profile.js.
 * 200 AgencyProfile   saved=true; logoKey/logoUrl unchanged
 * 400 VALIDATION_FAILED
 *
 * Upsert with one UpdateItem: creates the profile on the first call and never touches logoKey.
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const input = validate(body, profileBody);
    const { Attributes } = await doc.send(new commands.UpdateCommand(profileUpdate(input, ids.nowIso())));
    return http.ok(toProfile(Attributes), { 'Cache-Control': 'no-store' });
});
