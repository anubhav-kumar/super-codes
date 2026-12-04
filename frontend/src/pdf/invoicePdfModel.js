import { clientTaxLabel, paymentTermsLabel } from '../components/clients/clientList.js';
import { INVOICE_STATUS } from '../components/invoices/invoiceStatus.js';
import { formatDays } from '../utils/billing.js';
import { countryName } from '../utils/countries.js';
import { formatDate, formatMoney, formatNumber } from '../utils/format.js';
import { pdfText } from './pdfText.js';

/** Used when the agency has no brand colour (frontend plan, P-09). */
export const DEFAULT_BRAND_COLOR = '#4F46E5';

const HEX_COLOR = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

/** "#4f46e5" / "4F46E5" / "#abc" -> "#4F46E5" / "#AABBCC"; anything else -> the default. */
export function brandColorOf(value) {
    const m = HEX_COLOR.exec(String(value || '').trim());
    if (!m) return DEFAULT_BRAND_COLOR;
    const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
    return `#${hex.toUpperCase()}`;
}

/** The screen's formatMoney ("SGD 9,500.00"); "-" when the server sent no amount (the screen shows "–"). */
const money = (amount, currency) => formatMoney(amount, currency) || '-';

const has = (v) => v !== null && v !== undefined && String(v).trim() !== '';

/** "Société Générale / Gulf" -> "Societe-Generale-Gulf": A-Z a-z 0-9 . _ - only, runs of "-" collapsed. */
function fileNamePart(value, fallback) {
    const plain = String(value || '')
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^A-Za-z0-9._-]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^[-.]+|[-.]+$/g, '');
    return plain || fallback;
}

/**
 * "<invoice number or DRAFT>-<client name>-<YYYY-MM>.pdf", e.g. "INV-1042-TEST-Acme-Logistics-2026-11.pdf".
 * Characters outside A-Z a-z 0-9 . _ - become "-". The client name is the invoice's own clientName (the one the
 * header and the lists show).
 */
export function invoicePdfFileName(invoice) {
    const inv = invoice || {};
    const number = fileNamePart(inv.invoiceNumber, 'DRAFT');
    const client = fileNamePart(inv.clientName || (inv.client && inv.client.companyName), 'Client');
    const month = fileNamePart(inv.billingMonth, 'month');
    return `${number}-${client}-${month}.pdf`;
}

/** Multi-line text -> trimmed, non-empty, printable lines. */
function textLines(value) {
    return pdfText(value)
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
}

const labelled = (label, value) => (has(value) ? `${label} ${pdfText(value)}` : null);

function agencyBlock(a) {
    const legal = has(a.legalName) ? pdfText(a.legalName) : '';
    const trading = has(a.tradingName) ? pdfText(a.tradingName) : '';
    const name = legal || trading;
    const lines = [
        legal && trading && trading !== legal ? `Trading as ${trading}` : null,
        ...textLines(a.registeredAddress),
        has(a.country) ? pdfText(countryName(a.country)) : null,
        labelled('Company reg. no.', a.companyRegistrationNumber),
        labelled('Tax reg. no.', a.taxRegistrationNumber),
        has(a.contactEmail) ? pdfText(a.contactEmail) : null,
        has(a.contactPhone) ? pdfText(a.contactPhone) : null,
    ].filter(Boolean);
    return { name, lines };
}

function billToBlock(invoice) {
    const c = invoice.client || {};
    const name = pdfText(c.companyName || invoice.clientName || 'Client');
    const lines = [
        ...textLines(c.billingAddress),
        has(c.country) ? pdfText(countryName(c.country)) : null,
        labelled('Tax reg. no.', c.taxRegistrationNumber),
        labelled('Attn:', c.contactName),
        has(c.contactEmail) ? pdfText(c.contactEmail) : null,
        has(c.contactPhone) ? pdfText(c.contactPhone) : null,
    ].filter(Boolean);
    return { name, lines };
}

function metaRows(invoice) {
    const draft = invoice.status === INVOICE_STATUS.DRAFT;
    const terms = invoice.client ? invoice.client.paymentTermsDays : null;
    const termsText = paymentTermsLabel(terms);
    const rows = [
        { label: 'Invoice number', value: pdfText(invoice.invoiceNumber) || 'Not issued yet' },
        { label: 'Billing month', value: pdfText(invoice.billingMonth) },
    ];
    if (draft && !invoice.issueDate) {
        rows.push({ label: 'Issue date', value: 'When issued' });
        rows.push({ label: 'Due date', value: termsText ? `${termsText} after issue` : 'When issued' });
    } else {
        rows.push({ label: 'Issue date', value: formatDate(invoice.issueDate) || '-' });
        rows.push({ label: 'Due date', value: formatDate(invoice.dueDate) || '-' });
    }
    if (termsText) rows.push({ label: 'Payment terms', value: termsText });
    if (invoice.status === INVOICE_STATUS.CANCELLED && invoice.cancelledAt) {
        rows.push({ label: 'Cancelled on', value: formatDate(invoice.cancelledAt) });
    }
    return rows;
}

const RATE_UNIT = { DAILY: 'day', MONTHLY: 'month' };

/** Billable days: "19"; a monthly line also shows its working days ("19 of 20"), as its amount is prorated by them. */
function billableText(line) {
    const billable = formatDays(line.billableDays);
    if (line.rateType === 'MONTHLY') return `${billable} of ${formatDays(line.workingDays)}`;
    return billable;
}

function calculatedRows(invoice) {
    const lines = Array.isArray(invoice.calculatedLines) ? invoice.calculatedLines : [];
    return lines.map((line) => {
        const name = pdfText(line.employeeName || 'Unknown employee');
        const unit = RATE_UNIT[line.rateType];
        return {
            employee: line.employeeCode ? `${name} (${pdfText(line.employeeCode)})` : name,
            role: pdfText(line.role) || '-',
            billableDays: billableText(line),
            rate: `${money(line.rate, invoice.currency)}${unit ? ` / ${unit}` : ''}`,
            amount: money(line.amount, invoice.currency),
        };
    });
}

function manualRows(invoice) {
    const lines = Array.isArray(invoice.manualLines) ? invoice.manualLines : [];
    return lines.map((line) => ({
        description: pdfText(line.description) || '-',
        quantity: formatNumber(line.quantity, Number.isInteger(Number(line.quantity)) ? 0 : 2),
        unitAmount: money(line.unitAmount, invoice.currency),
        amount: money(line.amount, invoice.currency),
    }));
}

function bankRows(a) {
    const bank = a.bank || {};
    return [
        { label: 'Bank', value: bank.bankName },
        { label: 'Account name', value: bank.accountName },
        { label: 'Account number', value: bank.accountNumber },
        { label: 'SWIFT code', value: bank.swiftCode },
    ]
        .filter((r) => has(r.value))
        .map((r) => ({ label: r.label, value: pdfText(r.value) }));
}

/**
 * Invoice (as GET /invoices/{invoiceId} returns it) -> everything the PDF prints, as ready strings.
 *
 * The parties come from the invoice itself, exactly as the details screen (InvoiceParties.jsx) shows them: the API
 * sends the current agency profile and client for a DRAFT, and the copies taken at issue for ISSUED and CANCELLED.
 * Amounts are the invoice's stored values formatted with the screen's formatMoney; nothing is recalculated. Free
 * text goes through pdfText() (Helvetica covers Latin-1 only).
 */
export function invoicePdfModel(invoice) {
    const a = invoice.agency || {};
    const status = invoice.status;
    const currency = invoice.currency || '';
    const fileName = invoicePdfFileName(invoice);
    const taxLabel = clientTaxLabel({ taxLabel: invoice.taxLabel, taxRate: invoice.taxRate }) || 'Tax';
    return {
        fileName,
        title: fileName.replace(/\.pdf$/, ''),
        status,
        watermark: status === INVOICE_STATUS.DRAFT ? 'DRAFT' : status === INVOICE_STATUS.CANCELLED ? 'CANCELLED' : null,
        brandColor: brandColorOf(a.brandColor),
        logoUrl: a.logoUrl || null,
        agency: agencyBlock(a),
        billTo: billToBlock(invoice),
        meta: metaRows(invoice),
        currency,
        lines: calculatedRows(invoice),
        manualLines: manualRows(invoice),
        totals: [
            { label: 'Subtotal', value: money(invoice.subtotal, currency) },
            { label: pdfText(taxLabel), value: money(invoice.taxAmount, currency) },
        ],
        total: { label: 'Total', value: money(invoice.total, currency) },
        notes: pdfText(invoice.notes).trim(),
        bank: bankRows(a),
        footerNote: pdfText(a.invoiceFooterNote).trim(),
    };
}
