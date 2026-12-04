'use strict';

/**
 * The agency table (backend plan section 3.3) holds one item, id "PROFILE":
 *
 *   { id: 'PROFILE', entityType: 'AGENCY_PROFILE', legalName, tradingName, registeredAddress, country,
 *     companyRegistrationNumber, taxRegistrationNumber, contactEmail, contactPhone,
 *     bank: { bankName, accountName, accountNumber, swiftCode }, brandColor, invoicePrefix,
 *     nextInvoiceNumber, defaultPaymentTermsDays, invoiceFooterNote, logoKey, createdAt, updatedAt }
 *
 * Unset optional attributes are absent (never NULL); bank holds only the parts that are set and is
 * absent when none is. The item may exist without legalName when a logo was stored first (F-07);
 * "saved" is derived from legalName.
 */

const { fileUrl } = require('common/s3');

const PROFILE_ID = 'PROFILE';
const ENTITY_TYPE = 'AGENCY_PROFILE';

/** Values returned before the first PUT /agency/profile. */
const DEFAULTS = { invoicePrefix: 'INV-', nextInvoiceNumber: 1, defaultPaymentTermsDays: 30 };

/** Top-level optional text fields of the profile (cleared by PUT when left out). */
const OPTIONAL_FIELDS = [
    'tradingName',
    'companyRegistrationNumber',
    'taxRegistrationNumber',
    'contactEmail',
    'contactPhone',
    'brandColor',
    'invoiceFooterNote',
];
const REQUIRED_FIELDS = [
    'legalName',
    'registeredAddress',
    'country',
    'invoicePrefix',
    'nextInvoiceNumber',
    'defaultPaymentTermsDays',
];
const BANK_FIELDS = ['bankName', 'accountName', 'accountNumber', 'swiftCode'];

function agencyTable() {
    return process.env.AGENCY_TABLE;
}

const orNull = (value) => (value === undefined || value === null ? null : value);
const orDefault = (value, fallback) => (value === undefined || value === null ? fallback : value);

/** Public AgencyProfile object. `item` may be null (nothing stored yet). */
function toProfile(item) {
    const it = item || {};
    const bank = it.bank || {};
    return {
        saved: Boolean(it.legalName),
        legalName: orNull(it.legalName),
        tradingName: orNull(it.tradingName),
        registeredAddress: orNull(it.registeredAddress),
        country: orNull(it.country),
        companyRegistrationNumber: orNull(it.companyRegistrationNumber),
        taxRegistrationNumber: orNull(it.taxRegistrationNumber),
        contactEmail: orNull(it.contactEmail),
        contactPhone: orNull(it.contactPhone),
        bank: {
            bankName: orNull(bank.bankName),
            accountName: orNull(bank.accountName),
            accountNumber: orNull(bank.accountNumber),
            swiftCode: orNull(bank.swiftCode),
        },
        brandColor: orNull(it.brandColor),
        invoicePrefix: orDefault(it.invoicePrefix, DEFAULTS.invoicePrefix),
        nextInvoiceNumber: orDefault(it.nextInvoiceNumber, DEFAULTS.nextInvoiceNumber),
        defaultPaymentTermsDays: orDefault(it.defaultPaymentTermsDays, DEFAULTS.defaultPaymentTermsDays),
        invoiceFooterNote: orNull(it.invoiceFooterNote),
        logoKey: orNull(it.logoKey),
        logoUrl: fileUrl(it.logoKey || null),
        createdAt: orNull(it.createdAt),
        updatedAt: orNull(it.updatedAt),
    };
}

/**
 * UpdateItem input for PUT /agency/profile, from a validated body.
 * SET for every given field, REMOVE for every cleared optional field, so attributes this route does
 * not own (logoKey) and createdAt survive. Creates the item on the first call (upsert).
 */
function profileUpdate(input, now) {
    const set = ['#entityType = :entityType', '#createdAt = if_not_exists(#createdAt, :now)', '#updatedAt = :now'];
    const remove = [];
    const names = { '#entityType': 'entityType', '#createdAt': 'createdAt', '#updatedAt': 'updatedAt' };
    const values = { ':entityType': ENTITY_TYPE, ':now': now };

    const assign = (field, value) => {
        names[`#${field}`] = field;
        if (value === null || value === undefined) {
            remove.push(`#${field}`);
        } else {
            values[`:${field}`] = value;
            set.push(`#${field} = :${field}`);
        }
    };

    REQUIRED_FIELDS.forEach((field) => assign(field, input[field]));
    OPTIONAL_FIELDS.forEach((field) => assign(field, input[field]));

    const bank = {};
    BANK_FIELDS.forEach((field) => {
        if (input.bank && input.bank[field] !== null && input.bank[field] !== undefined) bank[field] = input.bank[field];
    });
    assign('bank', Object.keys(bank).length > 0 ? bank : null);

    return {
        TableName: agencyTable(),
        Key: { id: PROFILE_ID },
        UpdateExpression: `SET ${set.join(', ')}${remove.length ? ` REMOVE ${remove.join(', ')}` : ''}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ReturnValues: 'ALL_NEW',
    };
}

/**
 * UpdateItem input for PUT /agency/logo: SET logoKey (or REMOVE it when null). Touches nothing else
 * but entityType, createdAt (if_not_exists) and updatedAt, so it works before the profile is saved.
 */
function logoUpdate(logoKey, now) {
    const names = { '#entityType': 'entityType', '#createdAt': 'createdAt', '#updatedAt': 'updatedAt', '#logoKey': 'logoKey' };
    const values = { ':entityType': ENTITY_TYPE, ':now': now };
    const set = ['#entityType = :entityType', '#createdAt = if_not_exists(#createdAt, :now)', '#updatedAt = :now'];
    let remove = '';
    if (logoKey) {
        values[':logoKey'] = logoKey;
        set.push('#logoKey = :logoKey');
    } else {
        remove = ' REMOVE #logoKey';
    }
    return {
        TableName: agencyTable(),
        Key: { id: PROFILE_ID },
        UpdateExpression: `SET ${set.join(', ')}${remove}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ReturnValues: 'ALL_NEW',
    };
}

module.exports = { PROFILE_ID, ENTITY_TYPE, DEFAULTS, agencyTable, toProfile, profileUpdate, logoUpdate };
