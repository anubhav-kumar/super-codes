import { getSession, subscribeSession } from '../../auth/session.js';

/**
 * Salary changes made on this device that the salary list (GET /salaries) may not show yet, by employee id.
 * The list reads an eventually consistent index, so for about a second after a write it can miss a new entry,
 * show an edited entry's old values, or still show a deleted entry.
 *   - saved:   entries returned by POST (F-18) or PUT (F-20). They are added to the list, or replace its copy.
 *   - deleted: ids removed with DELETE (F-20). They are hidden from the list.
 * Each change is forgotten as soon as a fresh list (not from the cache) agrees with it, and after CHANGE_TTL_MS in
 * any case, so a change made elsewhere later is never shadowed by an old copy. Memory only, never stored, and
 * cleared when the user signs out, so the next user of the device does not see them.
 */
const CHANGE_TTL_MS = 60 * 1000;

/** employeeId -> { saved: Map<id, { salary, at }>, deleted: Map<id, at> } */
const byEmployee = new Map();

subscribeSession(() => {
    if (!getSession()) byEmployee.clear();
});

function changesOf(employeeId, create = false) {
    let changes = byEmployee.get(employeeId);
    if (!changes && create) {
        changes = { saved: new Map(), deleted: new Map() };
        byEmployee.set(employeeId, changes);
    }
    if (!changes) return null;
    const cutoff = Date.now() - CHANGE_TTL_MS;
    for (const [id, entry] of changes.saved) if (entry.at < cutoff) changes.saved.delete(id);
    for (const [id, at] of changes.deleted) if (at < cutoff) changes.deleted.delete(id);
    if (!create && changes.saved.size === 0 && changes.deleted.size === 0) {
        byEmployee.delete(employeeId);
        return null;
    }
    return changes;
}

// The listed copy is at least as new as the saved one (updatedAt is an ISO time; ISO times compare as strings).
function agrees(item, salary) {
    if (!salary.updatedAt || !item.updatedAt) return false;
    return String(item.updatedAt) >= String(salary.updatedAt);
}

/** Remembers a Salary returned by POST /salaries or PUT /salaries/{id}. A later save of the same id replaces it. */
export function rememberSavedSalary(salary) {
    if (!salary || !salary.employeeId || !salary.id) return;
    const changes = changesOf(salary.employeeId, true);
    changes.deleted.delete(salary.id);
    changes.saved.set(salary.id, { salary, at: Date.now() });
}

/** Remembers a delete (DELETE /salaries/{id} -> 204). An entry saved a moment ago is dropped from memory too. */
export function rememberDeletedSalary(employeeId, salaryId) {
    if (!employeeId || !salaryId) return;
    const changes = changesOf(employeeId, true);
    changes.saved.delete(salaryId);
    changes.deleted.set(salaryId, Date.now());
}

/**
 * The list as it is after this device's changes: deleted entries hidden, saved entries replacing the listed copy
 * (unless the listed copy is as new) or added when the list does not have them yet. Order is not kept.
 */
export function mergeSavedSalaries(employeeId, items) {
    const list = Array.isArray(items) ? items : [];
    const changes = changesOf(employeeId);
    if (!changes) return list;
    const out = [];
    const listed = new Set();
    for (const item of list) {
        listed.add(item.id);
        if (changes.deleted.has(item.id)) continue;
        const saved = changes.saved.get(item.id);
        out.push(saved && !agrees(item, saved.salary) ? saved.salary : item);
    }
    for (const [id, { salary }] of changes.saved) if (!listed.has(id)) out.push(salary);
    return out;
}

/**
 * Takes a fresh list (not from the cache) of this employee: forgets the saved entries it returns at the same or a
 * newer version, and the deleted ids it no longer returns. Returns true while some change is still not listed.
 */
export function confirmSavedSalaries(employeeId, items) {
    const changes = changesOf(employeeId);
    if (!changes) return false;
    const listed = new Map((items || []).map((item) => [item.id, item]));
    for (const [id, { salary }] of changes.saved) {
        const item = listed.get(id);
        // An entry saved without updatedAt counts as listed once the list has its id.
        if (item && (!salary.updatedAt || agrees(item, salary))) changes.saved.delete(id);
    }
    for (const id of changes.deleted.keys()) if (!listed.has(id)) changes.deleted.delete(id);
    return Boolean(changesOf(employeeId));
}
