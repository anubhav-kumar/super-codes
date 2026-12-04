'use strict';

/**
 * Items of the invoices table (backend plan section 3.10) and the public Invoice shape (P-08 API contract).
 *
 *   Invoice item: { id, entityType: 'INVOICE', clientId, clientName, billingMonth, status, invoiceNumber?,
 *                   issueDate?, dueDate?, currency, calculatedLines: [...], manualLines: [...], subtotal,
 *                   taxLabel, taxRate, taxAmount, total, notes?, warnings: [...], agencySnapshot?,
 *                   clientSnapshot?, calculatedAt, issuedAt?, cancelledAt?, cancelReason?, cancelledBy? (user id,
 *                   stored only, F-38), createdAt, updatedAt }
 *     GSIs: byMonth (billingMonth, createdAt), byClient (clientId, billingMonth).
 *
 *   Slot guard:   { id: 'SLOT#<clientId>#<YYYY-MM>', entityType: 'GUARD', invoiceId, createdAt }
 *     Exists while a non-cancelled invoice exists for that client and month. Written in the same
 *     TransactWriteItems as the new draft (attribute_not_exists(id)), so two concurrent generates for one
 *     client and month cannot both create a draft. Deleted on cancel and on draft delete (F-38).
 *   Number guard: { id: 'NUMBER#<invoiceNumber>', entityType: 'GUARD', invoiceId, createdAt } (F-37), kept
 *     forever, so a number is never issued twice (also after the agency sets its next number back).
 *   Guard items never carry clientId or billingMonth, so they never appear in an index.
 *
 * Optional attributes that are not set are absent from the item, never NULL; responses return null.
 * agencySnapshot / clientSnapshot (set at issue, F-37) use the shapes of agencyDetails / clientDetails below.
 */

const { fileUrl } = require('common/s3');

const INVOICE = 'INVOICE';
const GUARD = 'GUARD';
const STATUS = { DRAFT: 'DRAFT', ISSUED: 'ISSUED', CANCELLED: 'CANCELLED' };
const BY_MONTH_INDEX = 'byMonth';
const BY_CLIENT_INDEX = 'byClient';
/** Size limits (backend plan 3.10): keep an invoice item far below DynamoDB's 400 KB. */
const MAX_CALCULATED_LINES = 300;
const MAX_MANUAL_LINES = 50;

function invoicesTable() {
    return process.env.INVOICES_TABLE;
}

/** Id of the guard item "one non-cancelled invoice per client and month". */
function slotId(clientId, billingMonth) {
    return `SLOT#${clientId}#${billingMonth}`;
}

/** Id of the guard item "invoice number used" (F-37). */
function numberGuardId(invoiceNumber) {
    return `NUMBER#${invoiceNumber}`;
}

/**
 * A new DRAFT invoice item.
 *   client       client item (companyName, billingCurrency, taxLabel, taxRate)
 *   calculation  { calculatedLines, warnings } from utils/billing.calculateLines
 *   totals       { subtotal, taxAmount, total } from utils/billing.totals
 */
function newDraftItem({ id, client, billingMonth, calculation, totals, now }) {
    return {
        id,
        entityType: INVOICE,
        clientId: client.id,
        clientName: client.companyName,
        billingMonth,
        status: STATUS.DRAFT,
        currency: client.billingCurrency,
        calculatedLines: calculation.calculatedLines,
        manualLines: [],
        subtotal: totals.subtotal,
        taxLabel: client.taxLabel,
        taxRate: Number(client.taxRate),
        taxAmount: totals.taxAmount,
        total: totals.total,
        warnings: calculation.warnings,
        calculatedAt: now,
        createdAt: now,
        updatedAt: now,
    };
}

/** The slot guard item of an invoice. */
function slotItem(invoice) {
    return {
        id: slotId(invoice.clientId, invoice.billingMonth),
        entityType: GUARD,
        invoiceId: invoice.id,
        createdAt: invoice.createdAt,
    };
}

/** The number guard item of an issued invoice (F-37): written with attribute_not_exists(id), kept forever. */
function numberGuardItem(invoiceNumber, invoiceId, now) {
    return { id: numberGuardId(invoiceNumber), entityType: GUARD, invoiceId, createdAt: now };
}

const orNull = (value) => (value === undefined || value === null ? null : value);

/** A copy of a details object without its null fields (stored absent, never NULL); nested objects likewise. */
function withoutNulls(obj) {
    const out = {};
    for (const [key, value] of Object.entries(obj)) {
        if (value === null || value === undefined) continue;
        if (typeof value === 'object' && !Array.isArray(value)) {
            const inner = withoutNulls(value);
            if (Object.keys(inner).length > 0) out[key] = inner;
        } else {
            out[key] = value;
        }
    }
    return out;
}

/**
 * Agency details of an invoice, from the agency profile item (live, for drafts) or from agencySnapshot
 * (issued / cancelled). Also the shape F-37 stores as agencySnapshot (without logoUrl, which is derived).
 * `src` may be null (no profile saved yet): every field is then null.
 */
function agencyDetails(src) {
    const it = src || {};
    const bank = it.bank || {};
    return {
        legalName: orNull(it.legalName),
        tradingName: orNull(it.tradingName),
        registeredAddress: orNull(it.registeredAddress),
        country: orNull(it.country),
        companyRegistrationNumber: orNull(it.companyRegistrationNumber),
        taxRegistrationNumber: orNull(it.taxRegistrationNumber),
        contactEmail: orNull(it.contactEmail),
        contactPhone: orNull(it.contactPhone),
        bank: {
            bankName: orNull(bank.bankName),
            accountName: orNull(bank.accountName),
            accountNumber: orNull(bank.accountNumber),
            swiftCode: orNull(bank.swiftCode),
        },
        brandColor: orNull(it.brandColor),
        logoKey: orNull(it.logoKey),
        invoiceFooterNote: orNull(it.invoiceFooterNote),
    };
}

/** Client details of an invoice, from the client item (live, for drafts) or from clientSnapshot. */
function clientDetails(src) {
    const it = src || {};
    return {
        companyName: orNull(it.companyName),
        country: orNull(it.country),
        billingAddress: orNull(it.billingAddress),
        contactName: orNull(it.contactName),
        contactEmail: orNull(it.contactEmail),
        contactPhone: orNull(it.contactPhone),
        taxRegistrationNumber: orNull(it.taxRegistrationNumber),
        paymentTermsDays: orNull(it.paymentTermsDays),
    };
}

/**
 * The copies stored at issue (F-37): agencySnapshot / clientSnapshot in the agencyDetails / clientDetails shapes
 * (logoKey kept, logoUrl derived on read), null fields left out. Read back through agencyDetails / clientDetails.
 */
function issueSnapshots(agency, client) {
    return { agencySnapshot: withoutNulls(agencyDetails(agency)), clientSnapshot: withoutNulls(clientDetails(client)) };
}

/**
 * Public Invoice (details) object.
 *   item     invoice item
 *   agency   the agency profile item (used for DRAFT only; may be null)
 *   client   the client item (used for DRAFT only; may be null)
 * ISSUED and CANCELLED invoices show the snapshots taken at issue.
 */
function toInvoice(item, { agency = null, client = null } = {}) {
    const draft = item.status === STATUS.DRAFT;
    const agencyBlock = agencyDetails(draft ? agency : item.agencySnapshot);
    return {
        id: item.id,
        clientId: item.clientId,
        clientName: orNull(item.clientName),
        billingMonth: item.billingMonth,
        status: item.status,
        invoiceNumber: orNull(item.invoiceNumber),
        issueDate: orNull(item.issueDate),
        dueDate: orNull(item.dueDate),
        currency: item.currency,
        calculatedLines: (item.calculatedLines || []).map((line) => ({
            lineId: line.lineId,
            placementId: line.placementId,
            contractId: line.contractId,
            contractReference: orNull(line.contractReference),
            employeeId: line.employeeId,
            employeeName: orNull(line.employeeName),
            employeeCode: orNull(line.employeeCode),
            role: orNull(line.role),
            rateType: line.rateType,
            rate: line.rate,
            workingDays: line.workingDays,
            billableDays: line.billableDays,
            unmarkedDays: line.unmarkedDays,
            amount: line.amount,
        })),
        manualLines: (item.manualLines || []).map((line) => ({
            lineId: line.lineId,
            description: line.description,
            quantity: line.quantity,
            unitAmount: line.unitAmount,
            amount: line.amount,
        })),
        subtotal: item.subtotal,
        taxLabel: orNull(item.taxLabel),
        taxRate: item.taxRate,
        taxAmount: item.taxAmount,
        total: item.total,
        notes: orNull(item.notes),
        warnings: (item.warnings || []).map((w) => ({
            code: w.code,
            placementId: w.placementId,
            employeeName: orNull(w.employeeName),
            employeeCode: orNull(w.employeeCode),
            unmarkedDays: w.unmarkedDays,
        })),
        agency: { ...agencyBlock, logoUrl: fileUrl(agencyBlock.logoKey) },
        client: clientDetails(draft ? client : item.clientSnapshot),
        calculatedAt: item.calculatedAt,
        issuedAt: orNull(item.issuedAt),
        cancelledAt: orNull(item.cancelledAt),
        cancelReason: orNull(item.cancelReason),
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
}

/** Attributes an InvoiceSummary is built from (ProjectionExpression of the list queries, F-34). */
const SUMMARY_FIELDS = [
    'id',
    'entityType',
    'clientId',
    'clientName',
    'billingMonth',
    'status',
    'invoiceNumber',
    'issueDate',
    'dueDate',
    'currency',
    'subtotal',
    'taxAmount',
    'total',
    'warnings',
    'createdAt',
    'updatedAt',
];

/**
 * Public InvoiceSummary (lists, F-34). clientName and currency are the invoice's own, as in toInvoice: the
 * values its totals were calculated with (a DRAFT's are refreshed by recalculate, F-36), so list and details agree.
 */
function toInvoiceSummary(item) {
    return {
        id: item.id,
        clientId: item.clientId,
        clientName: orNull(item.clientName),
        billingMonth: item.billingMonth,
        status: item.status,
        invoiceNumber: orNull(item.invoiceNumber),
        issueDate: orNull(item.issueDate),
        dueDate: orNull(item.dueDate),
        currency: item.currency,
        subtotal: item.subtotal,
        taxAmount: item.taxAmount,
        total: item.total,
        warningCount: (item.warnings || []).length,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
    };
}

module.exports = {
    INVOICE,
    GUARD,
    STATUS,
    BY_MONTH_INDEX,
    BY_CLIENT_INDEX,
    MAX_CALCULATED_LINES,
    MAX_MANUAL_LINES,
    invoicesTable,
    slotId,
    numberGuardId,
    newDraftItem,
    slotItem,
    numberGuardItem,
    agencyDetails,
    clientDetails,
    issueSnapshots,
    toInvoice,
    SUMMARY_FIELDS,
    toInvoiceSummary,
};
