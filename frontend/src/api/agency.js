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
