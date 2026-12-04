import { request } from './client.js';

/** Agency profile (API contract P-02, service agency). Every call sends the token. */

/** What GET /agency/profile returns before the first save (saved: false, text fields null). */
export const AGENCY_PROFILE_DEFAULTS = {
    saved: false,
    legalName: null,
    tradingName: null,
    registeredAddress: null,
    country: null,
    companyRegistrationNumber: null,
    taxRegistrationNumber: null,
    contactEmail: null,
    contactPhone: null,
    bank: { bankName: null, accountName: null, accountNumber: null, swiftCode: null },
    brandColor: null,
    invoicePrefix: 'INV-',
    nextInvoiceNumber: 1,
    defaultPaymentTermsDays: 30,
    invoiceFooterNote: null,
    logoKey: null,
    logoUrl: null,
    createdAt: null,
    updatedAt: null,
};

/**
 * GET /agency/profile -> 200 AgencyProfile. Never 404: before the first save it returns the defaults
 * with saved: false. The service worker's API NetworkFirst rule caches it, so the profile reads offline.
 */
export function getAgencyProfile({ signal } = {}) {
    return request('/agency/profile', { signal });
}

/**
 * PUT /agency/profile -> 200 AgencyProfile (saved: true). Upsert of every editable field except the logo:
 * optional fields left out are cleared, logoKey/logoUrl are unchanged. Online only.
 * 400 VALIDATION_FAILED with details by field path (e.g. "bank.swiftCode").
 */
export function saveAgencyProfile(profile) {
    return request('/agency/profile', { method: 'PUT', body: profile });
}

/** The contract allows file names of 1-200 characters. Longer names keep their extension. */
function clampFileName(name, max = 200) {
    if (!name || name.length <= max) return name;
    const dot = name.lastIndexOf('.');
    const ext = dot > 0 && name.length - dot <= 10 ? name.slice(dot) : '';
    return `${name.slice(0, max - ext.length)}${ext}`;
}

/**
 * POST /agency/logo-uploads -> 201 { key, uploadUrl, uploadHeaders, url } (in `data`). Online only.
 * contentType is 'image/png' or 'image/jpeg'; size must be file.size (the signed Content-Length).
 * The upload URL is valid 15 minutes. 400 VALIDATION_FAILED for a wrong type or more than 2 MB.
 */
export function requestLogoUpload({ fileName, contentType, size }) {
    return request('/agency/logo-uploads', {
        method: 'POST',
        body: { fileName: clampFileName(fileName), contentType, size },
    });
}

/**
 * PUT /agency/logo -> 200 AgencyProfile with logoKey and logoUrl updated. Online only.
 * logoKey is a key from requestLogoUpload (after the S3 upload succeeded), or null to remove the logo.
 * Old logo files are kept, so issued invoices still show theirs.
 */
export function setAgencyLogo(logoKey) {
    return request('/agency/logo', { method: 'PUT', body: { logoKey: logoKey || null } });
}
