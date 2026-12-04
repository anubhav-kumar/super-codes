'use strict';

/**
 * Items of the contracts table (backend plan section 3.7) and the public Contract shape.
 *
 *   Contract item: { id, entityType: 'CONTRACT', listPk: 'CONTRACT', clientId, reference, startDate,
 *                    endDate?, weeklyOffDays: ['SAT', 'SUN', ...], status, notes?, endedAt?,
 *                    createdAt, updatedAt }
 *
 * Optional attributes that are not set are absent from the item, never NULL; responses return null.
 * The contract bills in its client's billingCurrency, which is not stored on the contract: the
 * response fields clientName and currency are read live from the client item.
 */

const { WEEKDAYS } = require('common/dates');

const CONTRACT = 'CONTRACT';
const LIST_PK = 'CONTRACT';
const BY_CLIENT_INDEX = 'byClient';
const BY_ALL_INDEX = 'byAll';
const STATUS = { ACTIVE: 'ACTIVE', ENDED: 'ENDED' };
const DEFAULT_WEEKLY_OFF_DAYS = ['SAT', 'SUN'];

function contractsTable() {
    return process.env.CONTRACTS_TABLE;
}

/** Weekday codes in MON..SUN order, so a contract always stores and returns them the same way. */
function sortWeekdays(days) {
    return [...days].sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b));
}

/** Editable attributes that may be absent from the item (cleared by PUT when null). */
const OPTIONAL_EDITABLE_FIELDS = ['endDate', 'notes'];

/**
 * The editable attributes of a contract item from validated contractFields input (create and PUT):
 * reference, startDate, weeklyOffDays (null = default SAT, SUN; stored MON..SUN), and endDate / notes
 * only when set.
 */
function editableAttributes(input) {
    const attrs = {
        reference: input.reference,
        startDate: input.startDate,
        weeklyOffDays: sortWeekdays(input.weeklyOffDays === null ? DEFAULT_WEEKLY_OFF_DAYS : input.weeklyOffDays),
    };
    if (input.endDate !== null) attrs.endDate = input.endDate;
    if (input.notes !== null) attrs.notes = input.notes;
    return attrs;
}

/** A new ACTIVE contract item from validated create input. */
function newContractItem(input, now) {
    return {
        id: input.id,
        entityType: CONTRACT,
        listPk: LIST_PK,
        clientId: input.clientId,
        ...editableAttributes(input),
        status: STATUS.ACTIVE,
        createdAt: now,
        updatedAt: now,
    };
}

const orNull = (value) => (value === undefined ? null : value);

/**
 * Public Contract object: every documented field, null when unset.
 * `client` is the client item (clients table) or null when it cannot be read; it supplies
 * clientName (companyName) and currency (billingCurrency).
 */
function toContract(item, client) {
    return {
        id: item.id,
        clientId: item.clientId,
        clientName: client ? client.companyName : null,
        currency: client ? client.billingCurrency : null,
        reference: item.reference,
        startDate: item.startDate,
        endDate: orNull(item.endDate),
        weeklyOffDays: item.weeklyOffDays || [],
        status: item.status,
        notes: orNull(item.notes),
        endedAt: orNull(item.endedAt),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
}

module.exports = {
    CONTRACT,
    LIST_PK,
    BY_CLIENT_INDEX,
    BY_ALL_INDEX,
    STATUS,
    DEFAULT_WEEKLY_OFF_DAYS,
    OPTIONAL_EDITABLE_FIELDS,
    contractsTable,
    sortWeekdays,
    editableAttributes,
    newContractItem,
    toContract,
};
