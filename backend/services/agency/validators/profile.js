'use strict';

/**
 * Body rules of PUT /agency/profile (F-06). Strings are trimmed; blank optional values become null.
 */

const { string, email, country, hexColor, integer, object } = require('common/validate');

const INVOICE_PREFIX = /^[A-Za-z0-9\-/_.#]+$/;
const SWIFT_CODE = /^[A-Za-z0-9]{8}([A-Za-z0-9]{3})?$/;

/** SWIFT/BIC: 8 or 11 letters or digits, returned uppercase. Optional. */
function swiftCode() {
    const base = string({ pattern: SWIFT_CODE, patternMessage: 'must be 8 or 11 letters or digits', optional: true });
    return (value, path, problems) => {
        const s = base(value, path, problems);
        return typeof s === 'string' ? s.toUpperCase() : s;
    };
}

const profileBody = {
    legalName: string({ max: 200 }),
    tradingName: string({ max: 200, optional: true }),
    registeredAddress: string({ max: 500 }),
    country: country(),
    companyRegistrationNumber: string({ max: 50, optional: true }),
    taxRegistrationNumber: string({ max: 50, optional: true }),
    contactEmail: email({ optional: true }),
    contactPhone: string({ max: 30, optional: true }),
    bank: object(
        {
            bankName: string({ max: 100, optional: true }),
            accountName: string({ max: 100, optional: true }),
            accountNumber: string({ max: 50, optional: true }),
            swiftCode: swiftCode(),
        },
        { optional: true }
    ),
    brandColor: hexColor({ optional: true }),
    invoicePrefix: string({
        max: 20,
        pattern: INVOICE_PREFIX,
        patternMessage: 'may contain only letters, digits and - / _ . #',
    }),
    nextInvoiceNumber: integer({ min: 1, max: 999999999 }),
    defaultPaymentTermsDays: integer({ min: 0, max: 365 }),
    invoiceFooterNote: string({ max: 1000, optional: true }),
};

module.exports = { profileBody };
