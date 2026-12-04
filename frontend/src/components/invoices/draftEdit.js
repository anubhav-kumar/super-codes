import { formatDays } from '../../utils/billing.js';
import { formatMoney } from '../../utils/format.js';
import { clientTaxLabel } from '../clients/clientList.js';

/** F-36 draft editing: shared texts, the "someone changed it" errors, and the Recalculate change summary. */

export const EDIT_OFFLINE_HINT = 'Connect to the internet to edit, issue or delete this draft.';

/**
 * True for a write answered with "the invoice is not what you saw any more": 409 INVOICE_NOT_DRAFT (issued or
 * cancelled meanwhile), any other 409 about the invoice's state, or 404 (deleted meanwhile). The page then closes
 * the sheet, says so in an Alert and loads the invoice again. TOO_MANY_PLACEMENTS (recalculate) is not one of them:
 * the draft is unchanged and the dialog shows it.
 */
export function isStaleWrite(error) {
    if (!error || error.offline) return false;
    if (error.status === 404) return true;
    return error.status === 409 && error.code !== 'TOO_MANY_PLACEMENTS';
}

/** The Alert text for a stale write (see isStaleWrite). */
export function staleWriteMessage(error) {
    if (error && error.status === 404) return 'This invoice no longer exists. Someone deleted it. Nothing was saved.';
    if (error && error.code === 'INVOICE_NOT_DRAFT') {
        return 'This invoice is no longer a draft: it was issued or cancelled meanwhile. Nothing was saved. The latest version is shown below.';
    }
    const server = error && error.message ? error.message.trim().replace(/\.?$/, '. ') : '';
    return `${server}Someone changed this invoice meanwhile. Nothing was saved. The latest version is shown below; make your change again.`;
}

const cents = (n) => Math.round(Number(n || 0) * 100);
const sameMoney = (a, b) => cents(a) === cents(b);

function employeeLabel(line) {
    const name = line.employeeName || 'Unknown employee';
    return line.employeeCode ? `${name} (${line.employeeCode})` : name;
}

const unmarkedTotal = (invoice) =>
    (invoice.warnings || []).reduce((sum, w) => sum + (w && w.code === 'UNMARKED_DAYS' ? Number(w.unmarkedDays) || 0 : 0), 0);

/**
 * What a recalculation changed, by comparing the invoice before (the copy on screen) with the Invoice the API
 * returned. Display only: every value is the server's.
 *   { changed, items: [{ key, text }], lines: { added: [text], removed: [text], changed: [text] }, totals: [text] }
 * Calculated lines are matched by placementId (the backend keeps a placement's lineId across recalculations).
 */
export function recalculationChanges(before, after) {
    const items = [];
    const ccyBefore = before.currency;
    const ccyAfter = after.currency;

    if ((before.clientName || '') !== (after.clientName || '')) {
        items.push({ key: 'client', text: `Client name: ${before.clientName || '–'} → ${after.clientName || '–'}` });
    }
    if (ccyBefore !== ccyAfter) {
        items.push({ key: 'currency', text: `Currency: ${ccyBefore || '–'} → ${ccyAfter || '–'}` });
    }
    const taxBefore = clientTaxLabel({ taxLabel: before.taxLabel, taxRate: before.taxRate }) || 'No tax';
    const taxAfter = clientTaxLabel({ taxLabel: after.taxLabel, taxRate: after.taxRate }) || 'No tax';
    if (taxBefore !== taxAfter) items.push({ key: 'tax', text: `Tax: ${taxBefore} → ${taxAfter}` });

    const key = (l) => l.placementId || l.lineId;
    const oldLines = new Map((before.calculatedLines || []).map((l) => [key(l), l]));
    const newLines = new Map((after.calculatedLines || []).map((l) => [key(l), l]));
    const lines = { added: [], removed: [], changed: [] };
    for (const [k, l] of newLines) {
        if (!oldLines.has(k)) lines.added.push(`${employeeLabel(l)}: ${formatMoney(l.amount, ccyAfter)}`);
    }
    for (const [k, l] of oldLines) {
        if (!newLines.has(k)) lines.removed.push(`${employeeLabel(l)}: ${formatMoney(l.amount, ccyBefore)}`);
    }
    for (const [k, b] of oldLines) {
        const a = newLines.get(k);
        if (!a) continue;
        const parts = [];
        if (b.rateType !== a.rateType || !sameMoney(b.rate, a.rate) || ccyBefore !== ccyAfter) {
            parts.push(`rate ${formatMoney(b.rate, ccyBefore)} → ${formatMoney(a.rate, ccyAfter)}`);
        }
        if (Number(b.workingDays) !== Number(a.workingDays)) {
            parts.push(`${formatDays(b.workingDays)} → ${formatDays(a.workingDays)} working days`);
        }
        if (Number(b.billableDays) !== Number(a.billableDays)) {
            parts.push(`${formatDays(b.billableDays)} → ${formatDays(a.billableDays)} billable days`);
        }
        if (!sameMoney(b.amount, a.amount)) parts.push(`${formatMoney(b.amount, ccyBefore)} → ${formatMoney(a.amount, ccyAfter)}`);
        if (parts.length) lines.changed.push(`${employeeLabel(a)}: ${parts.join(', ')}`);
    }

    const unmarkedBefore = unmarkedTotal(before);
    const unmarkedAfter = unmarkedTotal(after);
    if (unmarkedBefore !== unmarkedAfter) {
        items.push({ key: 'unmarked', text: `Unmarked working days: ${formatDays(unmarkedBefore)} → ${formatDays(unmarkedAfter)}` });
    }

    const totals = [];
    const money = (label, field) => {
        if (!sameMoney(before[field], after[field]) || ccyBefore !== ccyAfter) {
            totals.push(`${label}: ${formatMoney(before[field], ccyBefore)} → ${formatMoney(after[field], ccyAfter)}`);
        }
    };
    money('Subtotal', 'subtotal');
    money('Tax', 'taxAmount');
    money('Total', 'total');

    const changed =
        items.length > 0 || lines.added.length > 0 || lines.removed.length > 0 || lines.changed.length > 0 || totals.length > 0;
    return { changed, items, lines, totals };
}
