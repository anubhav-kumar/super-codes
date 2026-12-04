import { Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { addManualLine, removeManualLine, updateManualLine } from '../../api/invoices.js';
import useMutation from '../../hooks/useMutation.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import { formatMoney } from '../../utils/format.js';
import { firstError, isDecimalInRange, maxLength, required } from '../../utils/validation.js';
import FormActions from '../form/FormActions.jsx';
import FormError from '../form/FormError.jsx';
import MoneyField from '../form/MoneyField.jsx';
import TextField from '../form/TextField.jsx';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import Sheet from '../ui/Sheet.jsx';
import { isStaleWrite } from './draftEdit.js';

const MONEY_MAX = 999999999.99;
const QUANTITY_RE = /^\d*(\.\d{0,2})?$/;

const toText = (n) => (n === null || n === undefined || n === '' ? '' : String(n));

const validators = {
    description: (v) => firstError(required(v, 'Description'), maxLength(v, 200, 'description')),
    quantity: (v) =>
        firstError(
            required(v, 'Quantity'),
            isDecimalInRange(v, { min: 0, exclusiveMin: true, places: 2, kind: 'number' }),
            isDecimalInRange(v, { max: 100000, places: 2, kind: 'number', message: 'Enter a quantity of at most 100,000' })
        ),
    unitAmount: (v) =>
        firstError(
            required(v, 'Unit amount'),
            isDecimalInRange(v, {
                min: -MONEY_MAX,
                max: MONEY_MAX,
                places: 2,
                message: 'Enter an amount from -999,999,999.99 to 999,999,999.99',
            })
        ),
};

const validateAll = (form) => ({
    description: validators.description(form.description),
    quantity: validators.quantity(form.quantity),
    unitAmount: validators.unitAmount(form.unitAmount),
});

/**
 * Live preview of quantity × unit amount, rounded to 2 decimals, in integer cents. The one place the device computes
 * an invoice amount (frontend plan): the saved amount and the totals always come from the server.
 */
function previewAmount(form) {
    if (validators.quantity(form.quantity) || validators.unitAmount(form.unitAmount)) return null;
    const q = Math.round(Number(form.quantity) * 100);
    const u = Math.round(Number(form.unitAmount) * 100);
    return Math.round((q * u) / 100) / 100;
}

/** Server field errors of the one line being saved: 'manualLines[i].quantity' -> { quantity: message }. */
function lineFieldErrors(fieldErrors) {
    const out = {};
    for (const [path, message] of Object.entries(fieldErrors || {})) {
        const m = /^manualLines\[\d+\]\.(description|quantity|unitAmount)$/.exec(path);
        if (m && !out[m[1]]) out[m[1]] = message;
    }
    return out;
}

/** A server error that is not on one field, in words the user can act on. */
function bannerText(error, fieldErrors) {
    if (!error) return null;
    if (error.code !== 'VALIDATION_FAILED') return error.message;
    const entries = Object.entries(fieldErrors || {});
    if (entries.some(([p, m]) => /^manualLines\[\d+\]$/.test(p) && /amount/i.test(m))) {
        return 'The amount (quantity × unit amount) is too large. Use a smaller quantity or unit amount.';
    }
    if (entries.some(([p, m]) => p === 'manualLines' && /50/.test(m))) return 'An invoice can have up to 50 other items.';
    const other = entries.filter(([p]) => !/^manualLines\[\d+\]\.(description|quantity|unitAmount)$/.test(p));
    if (entries.length > 0 && other.length === 0) return null;
    if (other.length > 0) return `${other.map(([p, m]) => `${p}: ${m}`).join('. ')}. Close this sheet and try again.`;
    return error.message;
}

/**
 * Add, edit or remove one manual line ("Other items") of a draft (F-36). A Sheet: bottom sheet on phones, centered
 * modal from lg.
 *   Fields: Description* (1-200), Quantity* (> 0, at most 100,000, 2 decimals), Unit amount* (MoneyField with the
 *   invoice currency, negative allowed for a discount), and a live preview "Amount: SGD 300.00".
 *   "Save" sends PUT /invoices/{invoiceId} (api addManualLine / updateManualLine). On an existing line, "Remove"
 *   asks first, then sends the PUT without it (removeManualLine).
 * Online only: offline, Save and Remove are disabled with "Connect to the internet to save.".
 *
 *   invoice   the draft on screen (currency)
 *   line      the manual line to edit, or null to add one
 *   onSaved(invoice, message)  the Invoice the API returned and the toast text
 *   onStale(error)  a 409 / 404 (the invoice is no longer a draft, or was deleted): the page closes the sheet
 *   onClose()
 * Mount it only while open, so each opening starts from the line's values.
 */
export default function ManualLineSheet({ invoice, line, onSaved, onStale, onClose }) {
    const { online } = useOnlineStatus();
    const editing = Boolean(line);
    const currency = invoice.currency;

    const [form, setForm] = useState(() => ({
        description: line ? line.description || '' : '',
        quantity: line ? toText(line.quantity) : '1',
        unitAmount: line ? toText(line.unitAmount) : '',
    }));
    const [errors, setErrors] = useState({});
    const [confirmingRemove, setConfirmingRemove] = useState(false);
    // A new line keeps its id across retries, so a retry after a lost response does not add it twice.
    const lineIdRef = useRef(line ? line.lineId : crypto.randomUUID());

    const save = useMutation((body) => (editing ? updateManualLine(invoice.id, body) : addManualLine(invoice.id, body)));
    const remove = useMutation(() => removeManualLine(invoice.id, lineIdRef.current));
    const busy = save.running || remove.running;

    function change(field, value) {
        const next = { ...form, [field]: value };
        setForm(next);
        if (errors[field]) setErrors((e) => ({ ...e, [field]: validators[field](value) }));
        if (save.error) save.reset();
    }

    function blur(field) {
        if (errors[field]) setErrors((e) => ({ ...e, [field]: validators[field](form[field]) }));
    }

    async function handleSubmit(event) {
        event.preventDefault();
        if (busy) return;
        const found = validateAll(form);
        setErrors(found);
        if (Object.values(found).some(Boolean)) return;
        const res = await save.run({
            lineId: lineIdRef.current,
            description: form.description.trim(),
            quantity: Number(form.quantity),
            unitAmount: Number(form.unitAmount),
        });
        if (res.ok) onSaved(res.data, editing ? 'Saved' : 'Item added');
        else if (isStaleWrite(res.error)) onStale(res.error);
    }

    async function handleRemove() {
        if (busy) return;
        const res = await remove.run();
        if (res.ok) onSaved(res.data, 'Item removed');
        else if (isStaleWrite(res.error)) onStale(res.error);
    }

    const serverErrors = lineFieldErrors(save.fieldErrors);
    const fieldError = (f) => errors[f] || serverErrors[f] || null;
    const amount = previewAmount(form);

    if (confirmingRemove) {
        return (
            <ConfirmDialog
                open
                title="Remove this item?"
                message={`"${line.description}" is removed from the invoice, and the totals are updated.`}
                confirmLabel="Remove"
                tone="danger"
                busy={remove.running}
                error={remove.error}
                confirmDisabled={!online}
                onConfirm={handleRemove}
                onCancel={() => {
                    if (remove.running) return;
                    remove.reset();
                    setConfirmingRemove(false);
                }}
            >
                {!online && <p className="text-sm text-ink-muted">Connect to the internet to remove it.</p>}
            </ConfirmDialog>
        );
    }

    return (
        <Sheet open onClose={busy ? undefined : onClose} title={editing ? 'Edit item' : 'Add item'}>
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <FormError error={bannerText(save.error, save.fieldErrors)} />
                <TextField
                    label="Description"
                    name="description"
                    value={form.description}
                    onChange={(v) => change('description', v)}
                    onBlur={() => blur('description')}
                    error={fieldError('description')}
                    maxLength={200}
                    autoComplete="off"
                    required
                />
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                        label="Quantity"
                        name="quantity"
                        value={form.quantity}
                        onChange={(v) => {
                            const cleaned = v.replace(/,/g, '').trim();
                            if (QUANTITY_RE.test(cleaned)) change('quantity', cleaned);
                        }}
                        onBlur={() => blur('quantity')}
                        error={fieldError('quantity')}
                        inputMode="decimal"
                        autoComplete="off"
                        inputClassName="tabular-nums"
                        required
                    />
                    <MoneyField
                        label="Unit amount"
                        name="unitAmount"
                        value={form.unitAmount}
                        onChange={(v) => change('unitAmount', v)}
                        onBlur={() => blur('unitAmount')}
                        error={fieldError('unitAmount')}
                        currency={currency}
                        allowNegative
                        required
                    />
                </div>
                <p className="text-sm text-ink-muted">Use a negative unit amount for a discount.</p>
                <div className="flex items-baseline justify-between gap-3 rounded-md bg-canvas px-3 py-2 text-sm" aria-live="polite">
                    <span className="text-ink-muted">Amount</span>
                    <span className="font-semibold text-ink tabular-nums">
                        {amount === null ? '–' : formatMoney(amount, currency)}
                    </span>
                </div>
                <FormActions
                    submitLabel="Save"
                    submitting={save.running}
                    onCancel={onClose}
                    disabled={remove.running}
                    extra={
                        editing ? (
                            <Button
                                variant="ghost"
                                icon={Trash2}
                                onClick={() => {
                                    save.reset();
                                    setConfirmingRemove(true);
                                }}
                                disabled={busy || !online}
                                className="text-danger-700 hover:bg-danger-50"
                            >
                                Remove
                            </Button>
                        ) : null
                    }
                />
            </form>
        </Sheet>
    );
}
