/**
 * ISO 4217 currency codes in active use (no funds or precious metals).
 * Names come from the browser (Intl.DisplayNames) with the code as fallback.
 * Common Gulf and SEA codes are listed first in pickers.
 */
export const COMMON_CURRENCIES = [
    'SGD', 'AED', 'SAR', 'USD', 'EUR', 'GBP', 'INR', 'MYR', 'IDR', 'PHP', 'THB', 'QAR', 'KWD', 'BHD', 'OMR',
];

export const CURRENCY_CODES = [
    'AED', 'AFN', 'ALL', 'AMD', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM', 'BBD', 'BDT', 'BGN', 'BHD', 'BIF',
    'BMD', 'BND', 'BOB', 'BRL', 'BSD', 'BTN', 'BWP', 'BYN', 'BZD', 'CAD', 'CDF', 'CHF', 'CLP', 'CNY', 'COP',
    'CRC', 'CUP', 'CVE', 'CZK', 'DJF', 'DKK', 'DOP', 'DZD', 'EGP', 'ERN', 'ETB', 'EUR', 'FJD', 'FKP', 'GBP',
    'GEL', 'GHS', 'GIP', 'GMD', 'GNF', 'GTQ', 'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'IDR', 'ILS', 'INR', 'IQD',
    'IRR', 'ISK', 'JMD', 'JOD', 'JPY', 'KES', 'KGS', 'KHR', 'KMF', 'KPW', 'KRW', 'KWD', 'KYD', 'KZT', 'LAK',
    'LBP', 'LKR', 'LRD', 'LSL', 'LYD', 'MAD', 'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP', 'MRU', 'MUR', 'MVR',
    'MWK', 'MXN', 'MYR', 'MZN', 'NAD', 'NGN', 'NIO', 'NOK', 'NPR', 'NZD', 'OMR', 'PAB', 'PEN', 'PGK', 'PHP',
    'PKR', 'PLN', 'PYG', 'QAR', 'RON', 'RSD', 'RUB', 'RWF', 'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD', 'SHP',
    'SLE', 'SOS', 'SRD', 'SSP', 'STN', 'SVC', 'SYP', 'SZL', 'THB', 'TJS', 'TMT', 'TND', 'TOP', 'TRY', 'TTD',
    'TWD', 'TZS', 'UAH', 'UGX', 'USD', 'UYU', 'UZS', 'VES', 'VND', 'VUV', 'WST', 'XAF', 'XCD', 'XOF', 'XPF',
    'YER', 'ZAR', 'ZMW',
];

let names = null;
try {
    names = new Intl.DisplayNames(['en'], { type: 'currency' });
} catch {
    names = null;
}

/** "SGD" -> "Singapore Dollar" (or the code when the browser has no name). */
export function currencyName(code) {
    if (!code) return '';
    try {
        return (names && names.of(code)) || code;
    } catch {
        return code;
    }
}

/** Options for a SelectField: common codes first, then every code A-Z. Labels are "SGD - Singapore Dollar". */
export function currencyOptions() {
    const toOption = (code) => ({ value: code, label: `${code} – ${currencyName(code)}` });
    return {
        common: COMMON_CURRENCIES.map(toOption),
        all: CURRENCY_CODES.map(toOption),
    };
}
