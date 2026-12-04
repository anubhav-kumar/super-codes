'use strict';

/**
 * Request rules shared by the clients handlers.
 * clientFields: the editable fields, used by POST /clients (F-13) and PUT /clients/{clientId} (F-16).
 * newClient: clientFields plus the client-generated id (F-13).
 */

const { string, email, uuid, country, currency, integer, decimal } = require('common/validate');

const clientFields = {
    companyName: string({ max: 200 }),
    country: country(),
    billingAddress: string({ max: 500 }),
    contactName: string({ max: 100, optional: true }),
    contactEmail: email({ optional: true }),
    contactPhone: string({ max: 30, optional: true }),
    taxRegistrationNumber: string({ max: 50, optional: true }),
    billingCurrency: currency(),
    taxLabel: string({ max: 20 }),
    taxRate: decimal({ min: 0, max: 100, places: 2 }),
    paymentTermsDays: integer({ min: 0, max: 365 }),
    notes: string({ max: 2000, optional: true }),
};

const newClient = {
    id: uuid(),
    ...clientFields,
};

module.exports = { clientFields, newClient };
