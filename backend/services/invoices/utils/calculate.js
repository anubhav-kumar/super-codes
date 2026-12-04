'use strict';

/**
 * Reads a client's placements, contracts, employees and attendance for a month and runs the billing
 * calculation. Used by F-32 (generate) and later by F-33 (generate for all clients) and F-36 (recalculate).
 */

const { ids } = require('common');
const { monthStart, monthEnd } = require('common/dates');
const { calculateLines } = require('./billing');
const {
    getClientPlacementsInRange,
    getContractsById,
    getEmployeesById,
    getClientMonthEntries,
} = require('./store');

/**
 * -> { placementCount, calculatedLines, warnings } for the client's placements active at any time in the month
 *    (on ACTIVE and ENDED contracts). placementCount 0 means there is nothing to invoice; the reads of
 *    contracts, employees and attendance are then skipped.
 * GSI reads (placements byClient, attendance byClientMonth) are eventually consistent: a change made a
 * moment ago may not be included yet; "Recalculate" (F-36) picks it up.
 */
async function calculateClientMonth(clientId, billingMonth) {
    const placements = await getClientPlacementsInRange(clientId, monthStart(billingMonth), monthEnd(billingMonth));
    if (placements.length === 0) return { placementCount: 0, calculatedLines: [], warnings: [] };

    const [contracts, employees, entries] = await Promise.all([
        getContractsById(placements.map((p) => p.contractId)),
        getEmployeesById(placements.map((p) => p.employeeId)),
        getClientMonthEntries(clientId, billingMonth),
    ]);

    const { calculatedLines, warnings } = calculateLines({
        month: billingMonth,
        placements,
        contracts,
        employees,
        entries,
        newLineId: ids.newId,
    });
    return { placementCount: placements.length, calculatedLines, warnings };
}

module.exports = { calculateClientMonth };
