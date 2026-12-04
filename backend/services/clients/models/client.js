'use strict';

/**
 * Items of the clients table (backend plan section 3.5) and the public Client / ClientSummary shapes.
 *
 *   Client item: { id, entityType: 'CLIENT', listPk: 'CLIENT', nameSort: '<lower(companyName)>#<id>',
 *                  companyName, country, billingAddress, contactName?, contactEmail?, contactPhone?,
 *                  taxRegistrationNumber?, billingCurrency, taxLabel, taxRate, paymentTermsDays,
 *                  status, notes?, createdAt, updatedAt }
 *
 * Optional attributes that are not set are absent from the item, never NULL; responses return null.
 */

const CLIENT = 'CLIENT';
const LIST_PK = 'CLIENT';
const BY_NAME_INDEX = 'byName';
const STATUS = { ACTIVE: 'ACTIVE', ARCHIVED: 'ARCHIVED' };

/** Fields the client sends on create (F-13) and edit (F-16). */
const EDITABLE_FIELDS = [
    'companyName',
    'country',
    'billingAddress',
    'contactName',
    'contactEmail',
    'contactPhone',
    'taxRegistrationNumber',
    'billingCurrency',
    'taxLabel',
    'taxRate',
    'paymentTermsDays',
    'notes',
];

function clientsTable() {
    return process.env.CLIENTS_TABLE;
}

/** Sort key of the byName index. Recompute whenever companyName changes (F-16). */
function nameSort(companyName, id) {
    return `${companyName.toLowerCase()}#${id}`;
}

/** The editable fields of validated input, with null (unset) fields left out. */
function editableAttributes(input) {
    const out = {};
    for (const field of EDITABLE_FIELDS) {
        if (input[field] !== null && input[field] !== undefined) out[field] = input[field];
    }
    return out;
}

/** A new ACTIVE client item from validated create input. */
function newClientItem(input, now) {
    return {
        id: input.id,
        entityType: CLIENT,
        listPk: LIST_PK,
        nameSort: nameSort(input.companyName, input.id),
        ...editableAttributes(input),
        status: STATUS.ACTIVE,
        createdAt: now,
        updatedAt: now,
    };
}

const orNull = (value) => (value === undefined ? null : value);

/** Public Client object: every documented field, null when unset. */
function toClient(item) {
    return {
        id: item.id,
        companyName: item.companyName,
        country: item.country,
        billingAddress: item.billingAddress,
        contactName: orNull(item.contactName),
        contactEmail: orNull(item.contactEmail),
        contactPhone: orNull(item.contactPhone),
        taxRegistrationNumber: orNull(item.taxRegistrationNumber),
        billingCurrency: item.billingCurrency,
        taxLabel: item.taxLabel,
        taxRate: item.taxRate,
        paymentTermsDays: item.paymentTermsDays,
        status: item.status,
        notes: orNull(item.notes),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
}

/** Public ClientSummary object for lists (F-14). */
function toClientSummary(item) {
    return {
        id: item.id,
        companyName: item.companyName,
        country: item.country,
        billingCurrency: item.billingCurrency,
        status: item.status,
    };
}

module.exports = {
    CLIENT,
    LIST_PK,
    BY_NAME_INDEX,
    STATUS,
    EDITABLE_FIELDS,
    clientsTable,
    nameSort,
    editableAttributes,
    newClientItem,
    toClient,
    toClientSummary,
};
