import { countryName } from '../../utils/countries.js';

/** Client status values from the API. */
export const CLIENT_STATUS = { ACTIVE: 'ACTIVE', ARCHIVED: 'ARCHIVED' };

/** Same order as the server: company name, case-insensitively, then id. */
export function byCompanyName(a, b) {
    const name = (a.companyName || '').localeCompare(b.companyName || '', undefined, { sensitivity: 'base' });
    return name || String(a.id).localeCompare(String(b.id));
}

/** The client summaries of a listClients() result, sorted by company name. */
export function sortedClients(data) {
    const items = (data && Array.isArray(data.items) && data.items) || [];
    return [...items].sort(byCompanyName);
}

/** "Singapore · SGD" */
export function clientSubtitle(client) {
    return [countryName(client.country), client.billingCurrency].filter(Boolean).join(' · ');
}
