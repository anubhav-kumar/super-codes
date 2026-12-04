import { request, requestAllPages } from './client.js';

/**
 * Salary entries (API contract P-05, service salaries: /salaries). Every call sends the token. Writes are online only.
 * Salary: { id, employeeId, amount, currency, effectiveFrom: 'YYYY-MM-DD', note | null, createdAt, updatedAt }.
 * `amount` is the monthly gross salary.
 */

/**
 * F-18. POST /salaries -> 201 Salary, or 200 Salary when an entry with this `id` already exists
 * (retry after a lost response). `id` is generated on the device.
 * Body: { id, employeeId, amount (number > 0, <= 999999999.99, 2 decimals), currency (ISO 4217),
 * effectiveFrom (YYYY-MM-DD), note (<= 200, optional: left out when empty) }.
 * 409 EFFECTIVE_DATE_TAKEN: this employee already has an entry with this effectiveFrom.
 * 404 EMPLOYEE_NOT_FOUND. 400 VALIDATION_FAILED with details by field.
 */
export function createSalary(employeeId, data) {
    return request('/salaries', { method: 'POST', body: { ...data, employeeId } });
}

/**
 * F-19. GET /salaries?employeeId={employeeId} (unpaged) -> { items: [Salary], nextToken: null }: every entry of
 * the employee, newest effectiveFrom first. An unknown employee gives an empty list (no 404).
 * 400 VALIDATION_FAILED when employeeId is missing or not a UUID. The URL is stable, so the service worker's
 * api-get cache serves it offline for an employee opened before. The current and upcoming entries are worked
 * out on the device (salaryTimeline.js).
 */
export function listSalaries(employeeId, { signal } = {}) {
    return requestAllPages(`/salaries?employeeId=${encodeURIComponent(employeeId)}`, { signal });
}

/**
 * F-20. PUT /salaries/{salaryId} -> 200 Salary. A full replace of the editable fields:
 * { amount, currency, effectiveFrom, note (optional) } with the same rules as POST. An omitted note clears it.
 * The employee cannot change, so the path has no employeeId.
 * 409 EFFECTIVE_DATE_TAKEN: another entry of the employee already has this effectiveFrom.
 * 404 SALARY_NOT_FOUND. 400 VALIDATION_FAILED with details by field.
 */
export function updateSalary(salaryId, data) {
    return request(`/salaries/${encodeURIComponent(salaryId)}`, { method: 'PUT', body: data });
}

/** F-20. DELETE /salaries/{salaryId} -> 204, also when the entry is already gone. */
export function deleteSalary(salaryId) {
    return request(`/salaries/${encodeURIComponent(salaryId)}`, { method: 'DELETE' });
}
