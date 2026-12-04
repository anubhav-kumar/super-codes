import { getSession, subscribeSession } from '../../auth/session.js';

/**
 * Salary entries saved on this device that the salary list (GET /salaries) has not returned yet, by employee id.
 * The list reads an eventually consistent index, so an entry saved a moment ago can be missing for about a second.
 * F-18 remembers each saved entry; the salary section (F-19) shows these next to the list and forgets each one as
 * soon as a fresh list (not from the cache) contains it. Memory only, never stored, and cleared when the user signs
 * out, so the next user of the device does not see them.
 */
const byEmployee = new Map();

subscribeSession(() => {
    if (!getSession()) byEmployee.clear();
});

/** Remembers a Salary returned by POST /salaries. A retry of the same id replaces the earlier copy. */
export function rememberSavedSalary(salary) {
    if (!salary || !salary.employeeId) return;
    const list = (byEmployee.get(salary.employeeId) || []).filter((s) => s.id !== salary.id);
    byEmployee.set(salary.employeeId, [salary, ...list]);
}

/** Saved entries of this employee that the list has not returned yet. */
export function unconfirmedSalariesFor(employeeId) {
    return byEmployee.get(employeeId) || [];
}

/** Forgets the saved entries whose id is in `ids` (the ids a fresh list returned). */
export function confirmSavedSalaries(employeeId, ids) {
    const list = byEmployee.get(employeeId);
    if (!list) return;
    const seen = new Set(ids);
    const rest = list.filter((s) => !seen.has(s.id));
    if (rest.length) byEmployee.set(employeeId, rest);
    else byEmployee.delete(employeeId);
}
