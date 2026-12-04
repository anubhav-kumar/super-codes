import { useRef, useState } from 'react';
import CountrySelect from '../form/CountrySelect.jsx';
import CurrencySelect from '../form/CurrencySelect.jsx';
import FormActions from '../form/FormActions.jsx';
import FormError from '../form/FormError.jsx';
import TextArea from '../form/TextArea.jsx';
import TextField from '../form/TextField.jsx';
import Card from '../ui/Card.jsx';
import {
    firstError,
    isDecimalInRange,
    isEmail,
    isIntInRange,
    required,
    requiredChoice,
} from '../../utils/validation.js';

const TAX_LABEL_SUGGESTIONS = ['VAT', 'GST', 'SST'];

const FIELDS = [
    'companyName',
    'country',
    'billingAddress',
    'taxRegistrationNumber',
    'billingCurrency',
    'taxLabel',
    'taxRate',
    'paymentTermsDays',
    'contactName',
    'contactEmail',
    'contactPhone',
    'notes',
];

const OPTIONAL_TEXT = ['contactName', 'contactEmail', 'contactPhone', 'taxRegistrationNumber', 'notes'];

/** Empty add form. Payment terms default to 30 days on the add form only. */
export function emptyClientForm() {
    const form = Object.fromEntries(FIELDS.map((f) => [f, '']));
    form.paymentTermsDays = '30';
    return form;
}

/** Form values (all strings) from a Client, for the edit form. */
export function clientToForm(client) {
    const form = emptyClientForm();
    for (const f of FIELDS) {
        const v = client ? client[f] : null;
        form[f] = v === null || v === undefined ? '' : String(v);
    }
    return form;
}

/**
 * Request body for POST /clients and PUT /clients/{id} (without `id`).
 * Text is trimmed. Empty optional fields are left out. The tax rate is a percentage (15 means 15 %), as the API stores it.
 */
export function clientFormToBody(form) {
    const body = {
        companyName: form.companyName.trim(),
        country: form.country,
        billingAddress: form.billingAddress.trim(),
        billingCurrency: form.billingCurrency,
        taxLabel: form.taxLabel.trim(),
        taxRate: Number(form.taxRate.trim()),
        paymentTermsDays: Number.parseInt(form.paymentTermsDays.trim(), 10),
    };
    for (const f of OPTIONAL_TEXT) {
        const v = form[f].trim();
        if (v) body[f] = v;
    }
    return body;
}

function validate(form) {
    return {
        companyName: required(form.companyName, 'Company name'),
        country: requiredChoice(form.country, 'Country'),
        billingAddress: required(form.billingAddress, 'Billing address'),
        billingCurrency: requiredChoice(form.billingCurrency, 'Billing currency'),
        taxLabel: required(form.taxLabel, 'Tax label'),
        taxRate: firstError(
            required(form.taxRate, 'Tax rate'),
            isDecimalInRange(form.taxRate, { min: 0, max: 100, kind: 'percentage' })
        ),
        paymentTermsDays: firstError(
            required(form.paymentTermsDays, 'Payment terms'),
            isIntInRange(form.paymentTermsDays, { min: 0, max: 365, unit: 'days' })
        ),
        contactEmail: isEmail(form.contactEmail),
    };
}

/**
 * Add and edit client form (F-13, F-16).
 *
 *   initial      form values: emptyClientForm() or clientToForm(client)
 *   mutation     the page's useMutation result (running, error, fieldErrors)
 *   onSubmit     async (body) => { ok }   body from clientFormToBody; called only when the form is valid
 *   submitLabel, cancelTo
 *
 * Checks fields on submit, then on blur for fields already shown as invalid. Server field errors show on their
 * field; other server errors go in the banner at the top.
 */
export default function ClientForm({ initial, mutation, onSubmit, submitLabel = 'Save', cancelTo }) {
    const [form, setForm] = useState(initial);
    const [errors, setErrors] = useState({});
    const formRef = useRef(null);

    const change = (name) => (value) => setForm((f) => ({ ...f, [name]: value }));

    const revalidateShown = () =>
        setErrors((prev) => {
            const all = validate(form);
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
        if (mutation.running) return;
        const found = validate(form);
        setErrors(found);
        if (Object.values(found).some(Boolean)) {
            focusFirstError();
            return;
        }
        const res = await onSubmit(clientFormToBody(form));
        if (res && !res.ok) focusFirstError();
    }

    const fieldError = (name) => errors[name] || mutation.fieldErrors[name] || null;
    const hasServerFieldErrors = FIELDS.some((k) => mutation.fieldErrors[k]);
    const formError =
        mutation.error && !(mutation.error.code === 'VALIDATION_FAILED' && hasServerFieldErrors) ? mutation.error : null;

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

            <Card title="Company">
                <div className="space-y-4">
                    <TextField label="Company name" {...field('companyName')} autoComplete="off" maxLength={200} required />
                    <CountrySelect label="Country" {...field('country')} required />
                    <TextArea label="Billing address" {...field('billingAddress')} rows={3} maxLength={500} required />
                    <TextField
                        label="Tax registration number"
                        {...field('taxRegistrationNumber')}
                        autoComplete="off"
                        maxLength={50}
                    />
                </div>
            </Card>

            <Card title="Billing">
                <div className="grid gap-4 sm:grid-cols-2">
                    <CurrencySelect
                        label="Billing currency"
                        {...field('billingCurrency')}
                        hint="Contract and placement rates use this currency."
                        className="sm:col-span-2"
                        required
                    />
                    <TextField
                        label="Tax label"
                        {...field('taxLabel')}
                        list="client-tax-label-suggestions"
                        autoComplete="off"
                        maxLength={20}
                        required
                    />
                    <TextField
                        label="Tax rate"
                        {...field('taxRate')}
                        inputMode="decimal"
                        autoComplete="off"
                        suffix="%"
                        maxLength={6}
                        required
                    />
                    <TextField
                        label="Payment terms"
                        {...field('paymentTermsDays')}
                        inputMode="numeric"
                        autoComplete="off"
                        suffix="days"
                        maxLength={3}
                        required
                    />
                </div>
                <datalist id="client-tax-label-suggestions">
                    {TAX_LABEL_SUGGESTIONS.map((s) => (
                        <option key={s} value={s} />
                    ))}
                </datalist>
            </Card>

            <Card title="Contact">
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                        label="Contact person"
                        {...field('contactName')}
                        autoComplete="off"
                        maxLength={100}
                        className="sm:col-span-2"
                    />
                    <TextField
                        label="Email"
                        {...field('contactEmail')}
                        type="email"
                        inputMode="email"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={254}
                    />
                    <TextField
                        label="Phone"
                        {...field('contactPhone')}
                        type="tel"
                        inputMode="tel"
                        autoComplete="off"
                        maxLength={30}
                    />
                </div>
            </Card>

            <Card>
                <TextArea label="Notes" {...field('notes')} rows={4} maxLength={2000} />
            </Card>

            <FormActions submitLabel={submitLabel} submitting={mutation.running} cancelTo={cancelTo} />
        </form>
    );
}
