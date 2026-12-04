import { useRef, useState } from 'react';
import CurrencySelect from '../form/CurrencySelect.jsx';
import DateField from '../form/DateField.jsx';
import FormActions from '../form/FormActions.jsx';
import FormError from '../form/FormError.jsx';
import MoneyField from '../form/MoneyField.jsx';
import TextField from '../form/TextField.jsx';
import Card from '../ui/Card.jsx';
import { firstError, isDecimalInRange, maxLength, required, requiredChoice } from '../../utils/validation.js';

export const EFFECTIVE_DATE_TAKEN_MESSAGE = 'This employee already has a salary entry from this date.';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 999999999.99;
const NOTE_MAX = 200;

/** Form values are strings; '' means not set. */
export const EMPTY_SALARY_FORM = { amount: '', currency: '', effectiveFrom: '', note: '' };

/** Form field -> API field (server VALIDATION_FAILED details are shown on their field). */
const API_PATHS = { amount: 'amount', currency: 'currency', effectiveFrom: 'effectiveFrom', note: 'note' };

/**
 * Form values -> request body for POST /salaries (without `id` and `employeeId`).
 * The amount is sent as a number. An empty note is left out.
 */
export function formToSalaryBody(form) {
    const body = {
        amount: Number(form.amount),
        currency: form.currency,
        effectiveFrom: form.effectiveFrom,
    };
    const note = String(form.note || '').trim();
    if (note) body.note = note;
    return body;
}

function validate(form, takenDates) {
    return {
        amount: firstError(
            required(form.amount, 'Amount'),
            isDecimalInRange(form.amount, { min: 0, exclusiveMin: true }),
            isDecimalInRange(form.amount, { max: MAX_AMOUNT, message: 'Enter an amount of at most 999,999,999.99' })
        ),
        currency: requiredChoice(form.currency, 'Currency'),
        effectiveFrom: firstError(
            required(form.effectiveFrom, 'Effective-from date'),
            form.effectiveFrom && !DATE_RE.test(form.effectiveFrom) ? 'Enter a date like 2026-04-01' : null,
            form.effectiveFrom && takenDates.includes(form.effectiveFrom) ? EFFECTIVE_DATE_TAKEN_MESSAGE : null
        ),
        note: maxLength(String(form.note || '').trim(), NOTE_MAX, 'note'),
    };
}

/**
 * Salary entry form: amount (monthly gross), currency, effective-from date and note.
 * Used by Add salary (F-18); Edit salary (F-20) can reuse it with other initialValues and `extra` (Delete).
 *
 *   <SalaryForm initialValues={...} save={create} onSubmit={(body) => create.run(...)} cancelTo={detailsPath} />
 *
 * - `save` is the page's useMutation() result (running, error, fieldErrors).
 * - `onSubmit(body)` gets formToSalaryBody() and returns save.run()'s result ({ ok, data | error }).
 * - Checked on submit, then on blur for fields already shown as invalid. Focus goes to the first error.
 * - 409 EFFECTIVE_DATE_TAKEN shows "This employee already has a salary entry from this date." on the date
 *   field for every date the server rejected in this visit.
 * - Server field errors show on their field until it changes. Other errors (e.g. 404, offline) go in the banner.
 */
export default function SalaryForm({ initialValues = EMPTY_SALARY_FORM, save, onSubmit, submitLabel = 'Save', cancelTo, onCancel, extra }) {
    const [form, setForm] = useState(initialValues);
    const [errors, setErrors] = useState({});
    // Effective-from dates the server rejected with EFFECTIVE_DATE_TAKEN in this visit.
    const [takenDates, setTakenDates] = useState([]);
    // Fields changed since the last submit: their server field errors are hidden.
    const [changed, setChanged] = useState({});
    const formRef = useRef(null);

    const change = (name) => (value) => {
        setForm((f) => ({ ...f, [name]: value }));
        setChanged((c) => (c[name] ? c : { ...c, [name]: true }));
    };

    const revalidateShown = () =>
        setErrors((prev) => {
            const all = validate(form, takenDates);
            const out = {};
            for (const key of Object.keys(prev)) if (prev[key]) out[key] = all[key];
            return out;
        });

    const focusFirstError = () =>
        requestAnimationFrame(() => {
            const el = formRef.current && formRef.current.querySelector('[aria-invalid="true"]');
            if (el) el.focus();
        });

    async function handleSubmit(event) {
        event.preventDefault();
        if (save.running) return;
        const found = validate(form, takenDates);
        setErrors(found);
        if (Object.values(found).some(Boolean)) {
            focusFirstError();
            return;
        }

        setChanged({});
        const res = await onSubmit(formToSalaryBody(form));
        if (!res || res.ok) return;
        if (res.error && res.error.code === 'EFFECTIVE_DATE_TAKEN') {
            const nextTaken = [...takenDates, form.effectiveFrom];
            setTakenDates(nextTaken);
            setErrors(validate(form, nextTaken));
        }
        focusFirstError();
    }

    const serverFieldError = (name) => (changed[name] ? null : save.fieldErrors[API_PATHS[name]] || null);
    const fieldError = (name) => errors[name] || serverFieldError(name);
    const hasServerFieldErrors = Object.values(API_PATHS).some((path) => save.fieldErrors[path]);
    const formError =
        save.error &&
        save.error.code !== 'EFFECTIVE_DATE_TAKEN' &&
        !(save.error.code === 'VALIDATION_FAILED' && hasServerFieldErrors)
            ? save.error
            : null;

    const field = (name) => ({
        name,
        value: form[name],
        onChange: change(name),
        onBlur: revalidateShown,
        error: fieldError(name),
    });

    return (
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
            <FormError error={formError} />

            <Card title="Monthly gross salary">
                <div className="grid gap-4 sm:grid-cols-2">
                    <MoneyField {...field('amount')} label="Amount" currency={form.currency} required />
                    <CurrencySelect {...field('currency')} label="Currency" required />
                    <DateField
                        {...field('effectiveFrom')}
                        label="Effective from"
                        hint="The first day this salary applies."
                        required
                    />
                    <TextField
                        {...field('note')}
                        label="Note"
                        hint="For example: annual revision."
                        autoComplete="off"
                        maxLength={NOTE_MAX}
                    />
                </div>
            </Card>

            <FormActions submitLabel={submitLabel} submitting={save.running} cancelTo={cancelTo} onCancel={onCancel} extra={extra} />
        </form>
    );
}
