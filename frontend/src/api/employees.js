import { request, requestAllPages } from './client.js';

/** Employees (API contract P-03, service employees: /employees). Every call sends the token. */

/**
 * POST /employees -> 201 Employee (status ACTIVE), or 200 Employee when an employee with this `id` already
 * exists (retry after a lost response). `id` is generated on the device.
 * 409 EMPLOYEE_CODE_TAKEN: the code is used by another employee (compared case-insensitively).
 * 400 VALIDATION_FAILED: details by field path (e.g. "employeeCode", "bank.accountNumber").
 * Optional fields are left out when empty; `bank` only when one of its fields is set.
 */
export function createEmployee(data) {
    return request('/employees', { method: 'POST', body: data });
}

/**
 * GET /employees?status=ALL&limit=500, following nextToken -> { items: [EmployeeSummary], nextToken: null }.
 * EmployeeSummary: { id, fullName, employeeCode, jobTitle, countryOfWork, status: 'ACTIVE' | 'INACTIVE' },
 * sorted by fullName case-insensitively. Every status is loaded once and filtered and searched on the device,
 * so one cached response (stable URL) serves every filter offline. A page may hold fewer items than the limit.
 */
export function listEmployees({ signal } = {}) {
    return requestAllPages('/employees?status=ALL&limit=500', { signal });
}
