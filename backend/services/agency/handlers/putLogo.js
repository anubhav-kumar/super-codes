'use strict';

const { handler, http, ids } = require('common');
const { validate } = require('common/validate');
const { doc, commands } = require('common/database');
const { toProfile, logoUpdate } = require('../models/profile');
const { logoBody } = require('../validators/logo');

/**
 * PUT /agency/logo
 * Body: { logoKey: 'agency/<random8>-<name>' | null }   null (or blank) removes the logo
 * 200 AgencyProfile   logoKey and logoUrl updated; other fields unchanged
 * 400 VALIDATION_FAILED
 *
 * Upsert, so it works before the profile is saved (saved stays false). The old logo file is kept:
 * issued invoices may still show it.
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const input = validate(body, logoBody);
    const { Attributes } = await doc.send(new commands.UpdateCommand(logoUpdate(input.logoKey, ids.nowIso())));
    return http.ok(toProfile(Attributes), { 'Cache-Control': 'no-store' });
});
