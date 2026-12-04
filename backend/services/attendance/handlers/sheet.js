'use strict';

const { handler, http, errors } = require('common');
const { monthStart, monthEnd } = require('common/dates');
const { toEntry } = require('../models/entry');
const {
    isInsidePlacement,
    getClient,
    getClientPlacementsInRange,
    getContractsById,
    getEmployeesById,
    getClientMonthEntries,
} = require('../utils/store');
const { sheetQuery } = require('../validators/attendance');

const orNull = (value) => (value === undefined ? null : value);

/** employeeName (case-insensitive, unknown names last), then startDate, then placementId. */
function bySheetOrder(a, b) {
    if (a.employeeName !== b.employeeName) {
        if (a.employeeName === null) return 1;
        if (b.employeeName === null) return -1;
        const byName = a.employeeName.localeCompare(b.employeeName, undefined, { sensitivity: 'base' });
        if (byName !== 0) return byName;
    }
    if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
    return a.placementId < b.placementId ? -1 : a.placementId > b.placementId ? 1 : 0;
}

/**
 * GET /attendance/sheet?clientId=uuid&month=YYYY-MM
 * 200 { clientId, clientName, month, monthStart, monthEnd,
 *       placements: [{ placementId, contractId, contractReference, weeklyOffDays, employeeId, employeeName,
 *                      employeeCode, role, startDate, endDate }, ...],
 *       entries: [AttendanceEntry, ...] }
 *     placements = the client's placements active at any time in the month (on ACTIVE and ENDED contracts,
 *     archived clients included), sorted by employeeName then startDate.
 *     entries = every entry of those placements in the month that lies within the placement's current
 *     dates (entries left outside by a later date edit, F-26, are left out, as billing ignores them),
 *     date ascending.
 * 400 VALIDATION_FAILED   clientId or month missing / invalid
 * 404 CLIENT_NOT_FOUND
 *
 * Reads, in parallel: GetItem on clients (consistent) and Query byClient on placements (all pages);
 * then in parallel BatchGetItem on contracts (reference, weeklyOffDays), BatchGetItem on employees
 * (fullName, employeeCode) and Query byClientMonth on attendance (all pages).
 * GSI reads are eventually consistent: a write made a moment ago may not show yet.
 */
module.exports.handler = handler.wrap(async ({ query }) => {
    const { clientId, month } = sheetQuery(query);
    const from = monthStart(month);
    const to = monthEnd(month);

    const [client, placementItems] = await Promise.all([
        getClient(clientId),
        getClientPlacementsInRange(clientId, from, to),
    ]);
    if (!client) throw errors.notFound('CLIENT_NOT_FOUND', 'Client not found');

    const sheet = {
        clientId: client.id,
        clientName: orNull(client.companyName),
        month,
        monthStart: from,
        monthEnd: to,
        placements: [],
        entries: [],
    };
    if (placementItems.length === 0) return http.ok(sheet);

    const [contracts, employees, entryItems] = await Promise.all([
        getContractsById(placementItems.map((item) => item.contractId)),
        getEmployeesById(placementItems.map((item) => item.employeeId)),
        getClientMonthEntries(clientId, month),
    ]);

    sheet.placements = placementItems
        .map((item) => {
            const contract = contracts.get(item.contractId) || null;
            const employee = employees.get(item.employeeId) || null;
            return {
                placementId: item.id,
                contractId: item.contractId,
                contractReference: contract ? orNull(contract.reference) : null,
                weeklyOffDays: contract && Array.isArray(contract.weeklyOffDays) ? contract.weeklyOffDays : [],
                employeeId: item.employeeId,
                employeeName: employee ? orNull(employee.fullName) : null,
                employeeCode: employee ? orNull(employee.employeeCode) : null,
                role: item.role,
                startDate: item.startDate,
                endDate: orNull(item.endDate),
            };
        })
        .sort(bySheetOrder);

    const placementsById = new Map(placementItems.map((item) => [item.id, item]));
    sheet.entries = entryItems
        .filter((entry) => {
            const placement = placementsById.get(entry.placementId);
            return placement && isInsidePlacement(placement, entry.date);
        })
        .map(toEntry);

    return http.ok(sheet);
});
