import { todayIso } from './format.js';

/**
 * Placement helpers (frontend plan section 6, P-06). Used by contract details (F-23) and employee placements (F-27).
 * "Current" means start on or before today and no end date or an end date on or after today, using the
 * device's today (YYYY-MM-DD strings compare correctly as text).
 */

export const RATE_TYPE_LABELS = { DAILY: 'Daily rate', MONTHLY: 'Monthly rate' };

/** 'DAILY' -> "Daily rate". Unknown values are shown as they are. */
export function rateTypeLabel(rateType) {
    return RATE_TYPE_LABELS[rateType] || rateType || '';
}

export function isCurrent(placement, today = todayIso()) {
    if (!placement || !placement.startDate || placement.startDate > today) return false;
    return !placement.endDate || placement.endDate >= today;
}

export function isEnded(placement, today = todayIso()) {
    return Boolean(placement && placement.endDate && placement.endDate < today);
}

export function isUpcoming(placement, today = todayIso()) {
    return Boolean(placement && placement.startDate && placement.startDate > today);
}

/** startDate newest first, then id (stable). */
export function byStartDateDesc(a, b) {
    const start = String(b.startDate || '').localeCompare(String(a.startDate || ''));
    return start || String(a.id).localeCompare(String(b.id));
}

/** Current placements first, then the rest (upcoming, then ended), each newest start first. */
export function currentFirst(placements, today = todayIso()) {
    const list = Array.isArray(placements) ? [...placements].sort(byStartDateDesc) : [];
    return [...list.filter((p) => isCurrent(p, today)), ...list.filter((p) => !isCurrent(p, today))];
}

/** Badge props for a row that is not current: { label, tone }, or null for a current placement. */
export function placementBadge(placement, today = todayIso()) {
    if (isEnded(placement, today)) return { label: 'Ended', tone: 'neutral' };
    if (isUpcoming(placement, today)) return { label: 'Upcoming', tone: 'primary' };
    return null;
}

/**
 * True when `listed` (a placement in a loaded GET /contracts/{contractId}) is at least as new as `written` (the
 * Placement a create, edit or end returned). Uses updatedAt when both have it, else compares the editable fields.
 */
export function isUpToDate(listed, written) {
    if (!listed || !written) return false;
    if (listed.updatedAt && written.updatedAt) return listed.updatedAt >= written.updatedAt;
    return ['role', 'rateType', 'rateAmount', 'startDate', 'endDate'].every(
        (key) => (listed[key] ?? null) === (written[key] ?? null)
    );
}

/**
 * The contract's placements with `written` (a Placement just created, edited or ended) merged in: added when the
 * list lacks it, or put in place of an older listed copy. The contract's placements come from an eventually
 * consistent index (about 1 s behind) and may also be a cached copy. Returns { placements, pending }, where
 * pending is true while the list does not agree with `written` yet.
 */
export function mergeWrittenPlacement(placements, written) {
    const list = Array.isArray(placements) ? placements : [];
    if (!written || !written.id) return { placements: list, pending: false };
    const listed = list.find((p) => p.id === written.id);
    if (!listed) return { placements: [written, ...list], pending: true };
    if (isUpToDate(listed, written)) return { placements: list, pending: false };
    return { placements: list.map((p) => (p.id === written.id ? written : p)), pending: true };
}
