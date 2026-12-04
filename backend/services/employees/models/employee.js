'use strict';

/**
 * Items of the employees table (backend plan section 3.4) and the public Employee shape.
 *
 *   Employee item: { id, entityType: 'EMPLOYEE', listPk: 'EMPLOYEE', nameSort, fullName, employeeCode,
 *                    email?, phone?, countryOfWork, nationality?, jobTitle, joinDate, status,
 *                    bank? { bankName?, accountName?, accountNumber? }, notes?, createdAt, updatedAt }
 *   Code guard:    { id: 'CODE#<UPPERCASE employeeCode>', entityType: 'GUARD', employeeId }
 *
 * Optional attributes that are not set are absent from the item, never NULL; responses return null.
 * bank is stored only when at least one of its fields is set.
 */

const EMPLOYEE = 'EMPLOYEE';
const GUARD = 'GUARD';
const LIST_PK = EMPLOYEE;
const STATUS = { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' };
const BANK_FIELDS = ['bankName', 'accountName', 'accountNumber'];

function employeesTable() {
    return process.env.EMPLOYEES_TABLE;
}

/** Guard key for an employee code: codes are unique case-insensitively. */
function codeGuardId(employeeCode) {
    return `CODE#${employeeCode.toUpperCase()}`;
}

/** GSI byName sort key: lower(fullName) + '#' + id. Recompute whenever fullName changes. */
function nameSortOf(fullName, id) {
    return `${fullName.toLowerCase()}#${id}`;
}

const orUndefined = (value) => (value === null || value === undefined ? undefined : value);

/** Cleaned bank input -> stored map, or undefined when no bank field is set. */
function bankAttribute(bank) {
    if (!bank) return undefined;
    const out = {};
    for (const field of BANK_FIELDS) {
        if (bank[field] !== null && bank[field] !== undefined) out[field] = bank[field];
    }
    return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * The editable attributes from validated input (validators/employee.js employeeFields).
 * Every editable key is present; an unset optional one is undefined, so a Put drops it and an
 * update can REMOVE it.
 */
function editableAttributes(input) {
    return {
        fullName: input.fullName,
        employeeCode: input.employeeCode,
        email: orUndefined(input.email),
        phone: orUndefined(input.phone),
        countryOfWork: input.countryOfWork,
        nationality: orUndefined(input.nationality),
        jobTitle: input.jobTitle,
        joinDate: input.joinDate,
        bank: bankAttribute(input.bank),
        notes: orUndefined(input.notes),
    };
}

/** New ACTIVE employee item from validated newEmployee input. */
function newEmployeeItem(input, now) {
    return {
        id: input.id,
        entityType: EMPLOYEE,
        listPk: LIST_PK,
        nameSort: nameSortOf(input.fullName, input.id),
        ...editableAttributes(input),
        status: STATUS.ACTIVE,
        createdAt: now,
        updatedAt: now,
    };
}

/**
 * UpdateItem parameters for a full edit (F-11) from validated employeeFields input.
 * SETs every editable attribute that is set, REMOVEs every one that is not (absent, never NULL),
 * recomputes nameSort and sets updatedAt. status, createdAt and listPk are not touched.
 * Written only while the item is still an employee with code `expectedCode` (the stored value read
 * before the edit), so a concurrent code change is detected instead of leaving the CODE# guards wrong.
 */
function employeeUpdate(id, input, expectedCode, now) {
    const attributes = {
        ...editableAttributes(input),
        nameSort: nameSortOf(input.fullName, id),
        updatedAt: now,
    };
    const names = { '#entityType': 'entityType', '#employeeCode': 'employeeCode' };
    const values = { ':employee': EMPLOYEE, ':expectedCode': expectedCode };
    const set = [];
    const remove = [];

    for (const [key, value] of Object.entries(attributes)) {
        names[`#${key}`] = key;
        if (value === undefined) {
            remove.push(`#${key}`);
        } else {
            values[`:${key}`] = value;
            set.push(`#${key} = :${key}`);
        }
    }

    return {
        TableName: employeesTable(),
        Key: { id },
        UpdateExpression: `SET ${set.join(', ')}${remove.length > 0 ? ` REMOVE ${remove.join(', ')}` : ''}`,
        ConditionExpression: '#entityType = :employee AND #employeeCode = :expectedCode',
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
    };
}

function codeGuardItem(employeeCode, employeeId) {
    return { id: codeGuardId(employeeCode), entityType: GUARD, employeeId };
}

const orNull = (value) => (value === undefined ? null : value);

/** Public Employee object. Every field present; bank.accountNumber in full (the frontend masks it). */
function toEmployee(item) {
    const bank = item.bank || {};
    return {
        id: item.id,
        fullName: item.fullName,
        employeeCode: item.employeeCode,
        email: orNull(item.email),
        phone: orNull(item.phone),
        countryOfWork: item.countryOfWork,
        nationality: orNull(item.nationality),
        jobTitle: item.jobTitle,
        joinDate: item.joinDate,
        status: item.status,
        bank: {
            bankName: orNull(bank.bankName),
            accountName: orNull(bank.accountName),
            accountNumber: orNull(bank.accountNumber),
        },
        notes: orNull(item.notes),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
}

module.exports = {
    EMPLOYEE,
    GUARD,
    LIST_PK,
    STATUS,
    employeesTable,
    codeGuardId,
    nameSortOf,
    editableAttributes,
    newEmployeeItem,
    employeeUpdate,
    codeGuardItem,
    toEmployee,
};
