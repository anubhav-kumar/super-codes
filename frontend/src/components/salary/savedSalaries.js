import { getSession, subscribeSession } from '../../auth/session.js';

/**
 * Salary entries saved on this device in this app session, by employee id (memory only, never stored).
 * F-18 uses it so a saved entry shows on the employee details screen before the salary list (F-19) exists.
 * Cleared when the user signs out, so the next user of the device does not see them.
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

/** Entries saved for this employee in this session, the last saved first. */
export function savedSalariesFor(employeeId) {
    return byEmployee.get(employeeId) || [];
}
