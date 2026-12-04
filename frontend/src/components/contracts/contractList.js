import { formatDate } from '../../utils/format.js';

/** Contract status values from the API. */
export const CONTRACT_STATUS = { ACTIVE: 'ACTIVE', ENDED: 'ENDED' };

/** Same order as the server: startDate newest first, then reference, then id (stable on the device). */
export function byStartDateDesc(a, b) {
    const start = String(b.startDate || '').localeCompare(String(a.startDate || ''));
    if (start) return start;
    const ref = (a.reference || '').localeCompare(b.reference || '', undefined, { sensitivity: 'base' });
    return ref || String(a.id).localeCompare(String(b.id));
}

/** The contract list items of a listContracts() / listClientContracts() result, newest start first. */
export function sortedContracts(data) {
    const items = (data && Array.isArray(data.items) && data.items) || [];
    return [...items].sort(byStartDateDesc);
}

/** Active contracts first, then ended ones, each newest start first (client details section). */
export function activeFirst(contracts) {
    const active = contracts.filter((c) => c.status !== CONTRACT_STATUS.ENDED);
    const ended = contracts.filter((c) => c.status === CONTRACT_STATUS.ENDED);
    return [...active, ...ended];
}

/** "2026-01-01 → 2026-12-31", or "2026-01-01 → open" when there is no end date. */
export function contractDates(contract) {
    const start = formatDate(contract.startDate);
    const end = contract.endDate ? formatDate(contract.endDate) : 'open';
    return `${start} → ${end}`;
}

/** 3 -> "3 placed", 0 -> "None placed". A missing count gives ''. */
export function placedLabel(count) {
    if (count === null || count === undefined || count === '') return '';
    const n = Number(count);
    if (!Number.isFinite(n)) return '';
    return n === 0 ? 'None placed' : `${n} placed`;
}

/** "2026-01-01 → open · 3 placed" */
export function contractMeta(contract) {
    return [contractDates(contract), placedLabel(contract.currentPlacementCount)].filter(Boolean).join(' · ');
}

/** The status badge props: { label, tone }. */
export function contractStatusBadge(contract) {
    return contract.status === CONTRACT_STATUS.ENDED
        ? { label: 'Ended', tone: 'neutral' }
        : { label: 'Active', tone: 'success' };
}

/** /contracts/:id */
export const contractPath = (contract) => `/contracts/${encodeURIComponent(contract.id)}`;

/**
 * The placements a 409 error names (PLACEMENT_OUTSIDE_CONTRACT, PLACEMENTS_START_AFTER_END: details
 * [{ field: 'placements', message: <placementId> }]), looked up in the contract's placements, as
 * "Ravi Kumar (2026-02-01 → open)". Ids not in `placements` are skipped.
 */
export function namedPlacements(error, placements) {
    const ids = new Set(
        ((error && Array.isArray(error.details) && error.details) || [])
            .filter((d) => d && d.field === 'placements' && d.message)
            .map((d) => String(d.message))
    );
    return (placements || [])
        .filter((p) => ids.has(String(p.id)))
        .map((p) => `${p.employeeName || 'Unknown employee'} (${contractDates(p)})`);
}
