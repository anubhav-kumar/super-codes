import { INVOICE_STATUS } from './invoiceStatus.js';

/** F-37 Issue: when a draft can be issued, the expected due date, and the texts for the server's 409s. */

export const ISSUE_EMPTY_HINT = 'Add at least one line to issue.';
export const AGENCY_MISSING_MESSAGE = 'Save the agency profile before issuing invoices. Its details are copied onto every issued invoice.';
export const AGENCY_PROFILE_PATH = '/settings/agency';

const lineCount = (invoice) =>
    (Array.isArray(invoice.calculatedLines) ? invoice.calculatedLines.length : 0) +
    (Array.isArray(invoice.manualLines) ? invoice.manualLines.length : 0);

/**
 * The agency profile counts as saved once it has a legal name (the backend's check, F-06 requires it). For a DRAFT
 * the API sends the current profile in invoice.agency, so this needs no extra call.
 */
export const hasAgencyProfile = (invoice) => Boolean(invoice && invoice.agency && invoice.agency.legalName);

/**
 * Why this draft cannot be issued, or null: 'empty' (no calculated and no manual lines) or 'agency' (the agency
 * profile was never saved). The server checks both again (409 INVOICE_EMPTY / AGENCY_PROFILE_MISSING).
 */
export function issueBlocker(invoice) {
    if (!invoice || invoice.status !== INVOICE_STATUS.DRAFT) return null;
    if (lineCount(invoice) === 0) return 'empty';
    if (!hasAgencyProfile(invoice)) return 'agency';
    return null;
}

/** The draft's UNMARKED_DAYS warnings (as of its last calculation). */
export const unmarkedWarnings = (invoice) =>
    (invoice.warnings || []).filter((w) => w && w.code === 'UNMARKED_DAYS' && Number(w.unmarkedDays) > 0);

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (n) => String(n).padStart(2, '0');

/** True for a real calendar date written as YYYY-MM-DD. */
export function isIsoDate(value) {
    const m = DATE_RE.exec(value || '');
    if (!m) return false;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/** ('2026-12-04', 30) -> '2027-01-03'. Null for an invalid date or a missing number of days. */
export function addDays(date, days) {
    if (!isIsoDate(date) || !Number.isInteger(days)) return null;
    const m = DATE_RE.exec(date);
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * The payment terms the server will use for the due date: the client's paymentTermsDays (invoice.client, current
 * for a draft), else the agency's defaultPaymentTermsDays (from GET /agency/profile, when loaded). Null if unknown.
 * Display only: the server sets the real due date.
 */
export function paymentTermsFor(invoice, profile) {
    const days = invoice && invoice.client ? invoice.client.paymentTermsDays : null;
    if (Number.isInteger(days)) return days;
    const fallback = profile ? Number(profile.defaultPaymentTermsDays) : NaN;
    return Number.isInteger(fallback) ? fallback : null;
}

/** 409 codes the Issue dialog shows itself (with "Open agency profile"); the draft on screen is still right. */
export const ISSUE_AGENCY_CODES = ['AGENCY_PROFILE_MISSING', 'INVOICE_NUMBER_TAKEN'];

/**
 * True when the issue failed because the invoice is not what the screen shows any more: 404 (deleted), 409
 * INVOICE_NOT_DRAFT (issued or cancelled meanwhile, also by an earlier attempt whose answer was lost) or 409
 * INVOICE_EMPTY (its lines were removed meanwhile). The page closes the dialog, says so and reloads the invoice.
 */
export function isIssueStale(error) {
    if (!error || error.offline) return false;
    if (error.status === 404) return true;
    return error.status === 409 && !ISSUE_AGENCY_CODES.includes(error.code);
}

/**
 * The page notice ({ title, tone, message, gone }) for a stale issue (see isIssueStale): the F-36 "Not saved" danger
 * Alert, with wording for issuing. The page reloads the invoice, so an invoice issued meanwhile shows as Issued.
 */
export function issueStaleNotice(error) {
    if (error && error.status === 404) {
        return {
            title: 'Not saved',
            tone: 'danger',
            message: 'This invoice no longer exists. Someone deleted it. Nothing was issued.',
            gone: true,
        };
    }
    if (error && error.code === 'INVOICE_NOT_DRAFT') {
        return {
            title: 'Not saved',
            tone: 'danger',
            message:
                'This invoice is no longer a draft: it was issued or cancelled meanwhile (or an earlier try already issued it). Nothing more was done. The latest version is shown below.',
            gone: false,
        };
    }
    if (error && error.code === 'INVOICE_EMPTY') {
        return {
            title: 'Not saved',
            tone: 'danger',
            message: 'This draft has no lines, so it cannot be issued. Someone may have removed them meanwhile. The latest version is shown below.',
            gone: false,
        };
    }
    const server = error && error.message ? error.message.trim().replace(/\.?$/, '. ') : '';
    return {
        title: 'Not saved',
        tone: 'danger',
        message: `${server}Someone changed this invoice meanwhile. The latest version is shown below; check it and issue again.`,
        gone: false,
    };
}
