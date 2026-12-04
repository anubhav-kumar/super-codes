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

const percentFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

/** ({ taxLabel: 'VAT', taxRate: 15 }) -> "VAT 15%". The rate is a percentage (15 means 15 %). */
export function clientTaxLabel(client) {
    const rate = Number(client.taxRate);
    const percent = client.taxRate === null || client.taxRate === undefined || !Number.isFinite(rate)
        ? ''
        : `${percentFormat.format(rate)}%`;
    return [client.taxLabel, percent].filter(Boolean).join(' ');
}

/** 30 -> "30 days", 1 -> "1 day". */
export function paymentTermsLabel(days) {
    if (days === null || days === undefined || days === '') return '';
    return Number(days) === 1 ? '1 day' : `${days} days`;
}
