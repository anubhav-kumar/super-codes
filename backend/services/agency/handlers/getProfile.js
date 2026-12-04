'use strict';

const { handler, http } = require('common');
const { doc, commands } = require('common/database');
const { PROFILE_ID, agencyTable, toProfile } = require('../models/profile');

/**
 * GET /agency/profile
 * 200 AgencyProfile   never 404: before the first save, saved=false, text fields null and the
 *                     defaults invoicePrefix "INV-", nextInvoiceNumber 1, defaultPaymentTermsDays 30
 */
module.exports.handler = handler.wrap(async () => {
    const { Item } = await doc.send(
        new commands.GetCommand({ TableName: agencyTable(), Key: { id: PROFILE_ID }, ConsistentRead: true })
    );
    return http.ok(toProfile(Item || null), { 'Cache-Control': 'no-store' });
});
