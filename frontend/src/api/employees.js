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

/**
 * GET /employees/{employeeId} -> 200 Employee (every field; bank.accountNumber in full, masked on screen).
 * 404 EMPLOYEE_NOT_FOUND: unknown id (also an id that is not a UUID).
 * The response holds contact and bank details: show it only on the details screen and never log it.
 */
export function getEmployee(employeeId, { signal } = {}) {
    return request(`/employees/${encodeURIComponent(employeeId)}`, { signal });
}

/**
 * PUT /employees/{employeeId} -> 200 Employee (status and createdAt unchanged). Body: the same fields as
 * POST /employees without `id`. Full replace: optional fields left out are cleared (formToEmployeeBody).
 * 404 EMPLOYEE_NOT_FOUND, 409 EMPLOYEE_CODE_TAKEN (another employee has the code, case-insensitive),
 * 400 VALIDATION_FAILED with details by field path. Online only.
 */
export function updateEmployee(employeeId, data) {
    return request(`/employees/${encodeURIComponent(employeeId)}`, { method: 'PUT', body: data });
}

/**
 * F-12. status 'INACTIVE' -> POST /employees/{employeeId}/deactivate, 'ACTIVE' -> POST /employees/{employeeId}/reactivate.
 * No body. 200 Employee with the new status (also when it already had it). 404 EMPLOYEE_NOT_FOUND.
 * Placements and history are not changed; employees are never deleted. Online only.
 */
export function setEmployeeStatus(employeeId, status) {
    const action = status === 'INACTIVE' ? 'deactivate' : 'reactivate';
    return request(`/employees/${encodeURIComponent(employeeId)}/${action}`, { method: 'POST' });
}
