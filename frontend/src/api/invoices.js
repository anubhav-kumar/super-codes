import { request } from './client.js';

/** Invoices (API contract P-08, service invoices: /invoices). Every call sends the token. */

/**
 * POST /invoices with { id, clientId, billingMonth: 'YYYY-MM' } (F-32). `id` is generated on the device.
 *   201 Invoice: a new DRAFT with one calculated line per placement of the client active in the month.
 *   200 Invoice: a non-cancelled invoice already exists for this client and month (also an idempotent retry).
 *       Its id may differ from the one sent: open the returned id.
 *   400 VALIDATION_FAILED (details [{ field, message }]), 404 CLIENT_NOT_FOUND,
 *   409 NO_ACTIVE_PLACEMENTS ("This client has no placements active in 2026-11"; nothing is created).
 * A draft is created even when some working days are Unmarked: see invoice.warnings (code UNMARKED_DAYS).
 * Returns the whole client.js result, so the caller can tell 201 (created) from 200 (already existed).
 *
 * Invoice: { id, clientId, clientName, billingMonth, status: 'DRAFT' | 'ISSUED' | 'CANCELLED', invoiceNumber | null,
 *   issueDate | null, dueDate | null, currency, calculatedLines: [{ lineId, placementId, contractId, contractReference,
 *   employeeId, employeeName, employeeCode, role, rateType: 'DAILY' | 'MONTHLY', rate, workingDays, billableDays,
 *   unmarkedDays, amount }], manualLines: [{ lineId, description, quantity, unitAmount, amount }], subtotal, taxLabel,
 *   taxRate, taxAmount, total, notes | null, warnings: [{ code, placementId, employeeName, employeeCode, unmarkedDays }],
 *   agency: {...}, client: {...}, calculatedAt, issuedAt, cancelledAt, cancelReason, createdAt, updatedAt }.
 * Amounts are computed and rounded (2 decimals) by the server; the device never recalculates them.
 */
export function createDraft({ id, clientId, billingMonth }) {
    return request('/invoices', { method: 'POST', body: { id, clientId, billingMonth } });
}

/**
 * GET /invoices/{invoiceId} -> 200 Invoice, or 404 INVOICE_NOT_FOUND.
 * A stable GET URL, so the service worker cache keeps the last version for offline reading.
 */
export function getInvoice(invoiceId, { signal } = {}) {
    return request(`/invoices/${encodeURIComponent(invoiceId)}`, { signal });
}
