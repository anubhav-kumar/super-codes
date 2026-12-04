'use strict';

/**
 * Builds the public Invoice (details) response of an invoice item: a DRAFT shows the current agency profile
 * and client (read live), ISSUED and CANCELLED show the snapshots taken at issue (no extra reads).
 */

const { STATUS, toInvoice } = require('../models/invoice');
const { getAgencyProfile, getClient } = require('./store');

/** knownClient: the invoice's client item when the caller has already read it (saves a read). */
async function invoiceDetails(item, knownClient = null) {
    if (item.status !== STATUS.DRAFT) return toInvoice(item);
    const [agency, client] = await Promise.all([
        getAgencyProfile(),
        knownClient && knownClient.id === item.clientId ? knownClient : getClient(item.clientId),
    ]);
    return toInvoice(item, { agency, client });
}

module.exports = { invoiceDetails };
