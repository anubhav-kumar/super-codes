import { useRef, useState } from 'react';
import CountrySelect from '../form/CountrySelect.jsx';
import FormActions from '../form/FormActions.jsx';
import FormError from '../form/FormError.jsx';
import TextArea from '../form/TextArea.jsx';
import TextField from '../form/TextField.jsx';
import Card from '../ui/Card.jsx';
import { ColorSwatch } from './AgencyProfileView.jsx';
import { firstError, isEmail, isHexColor, isIntInRange, required, requiredChoice } from '../../utils/validation.js';

// Form keys are the API's field paths, so server field errors ("bank.swiftCode") land on their field.
const TEXT_FIELDS = [
    'legalName',
    'tradingName',
    'registeredAddress',
    'country',
    'companyRegistrationNumber',
    'taxRegistrationNumber',
    'contactEmail',
    'contactPhone',
    'brandColor',
    'invoicePrefix',
    'invoiceFooterNote',
];
const BANK_FIELDS = ['bankName', 'accountName', 'accountNumber', 'swiftCode'];
const NUMBER_FIELDS = ['nextInvoiceNumber', 'defaultPaymentTermsDays'];
const ALL_FIELDS = [...TEXT_FIELDS, ...BANK_FIELDS.map((f) => `bank.${f}`), ...NUMBER_FIELDS];

const PREFIX_RE = /^[A-Za-z0-9\-/_.#]+$/;
const SWIFT_RE = /^[A-Za-z0-9]{8}([A-Za-z0-9]{3})?$/;
const MAX_INVOICE_NUMBER = 999999999;

const str = (v) => (v === null || v === undefined ? '' : String(v));

function toForm(profile) {
    const form = {};
    for (const f of TEXT_FIELDS) form[f] = str(profile[f]);
    for (const f of BANK_FIELDS) form[`bank.${f}`] = str(profile.bank && profile.bank[f]);
    for (const f of NUMBER_FIELDS) form[f] = str(profile[f]);
    return form;
}

/** "#1a73e8" or "1a73e8" -> "#1A73E8". Anything else is returned trimmed, for the hex check to reject. */
function normalizeColor(value) {
    const text = value.trim();
    if (/^#?[0-9a-fA-F]{6}$/.test(text)) return `#${text.replace('#', '').toUpperCase()}`;
    return text;
}

function validate(form) {
    const prefix = form.invoicePrefix.trim();
    const swift = form['bank.swiftCode'].trim();
    return {
        legalName: required(form.legalName, 'Legal name'),
        registeredAddress: required(form.registeredAddress, 'Registered address'),
        country: requiredChoice(form.country, 'Country'),
        contactEmail: isEmail(form.contactEmail),
        'bank.swiftCode': swift && !SWIFT_RE.test(swift) ? 'Enter a SWIFT code of 8 or 11 letters and digits' : null,
        brandColor: isHexColor(normalizeColor(form.brandColor)),
        invoicePrefix: firstError(
            required(form.invoicePrefix, 'Invoice number prefix'),
            prefix && !PREFIX_RE.test(prefix) ? 'Use only letters, digits and - / _ . #' : null
        ),
        nextInvoiceNumber: firstError(
            required(form.nextInvoiceNumber, 'Next invoice number'),
            isIntInRange(form.nextInvoiceNumber, { min: 1 }),
            isIntInRange(form.nextInvoiceNumber, {
                min: 1,
                max: MAX_INVOICE_NUMBER,
                message: `Enter a whole number up to ${MAX_INVOICE_NUMBER}`,
            })
        ),
        defaultPaymentTermsDays: firstError(
            required(form.defaultPaymentTermsDays, 'Default payment terms'),
            isIntInRange(form.defaultPaymentTermsDays, { min: 0, max: 365, unit: 'days' })
        ),
    };
}

/** The PUT /agency/profile body: trimmed strings, empty optional fields left out (the server clears them). */
function toBody(form) {
    const body = {};
    for (const f of TEXT_FIELDS) {
        const value = f === 'brandColor' ? normalizeColor(form[f]) : form[f].trim();
        if (value) body[f] = value;
    }
    const bank = {};
    for (const f of BANK_FIELDS) {
        const value = form[`bank.${f}`].trim();
        if (value) bank[f] = f === 'swiftCode' ? value.toUpperCase() : value;
    }
    if (Object.keys(bank).length > 0) body.bank = bank;
    for (const f of NUMBER_FIELDS) body[f] = parseInt(form[f].trim(), 10);
    return body;
}

/**
 * Edit form for the agency profile (F-06): every field except the logo, in the view's card groups.
 * `save` is a useMutation around saveAgencyProfile. onSaved(profile) gets the saved AgencyProfile.
 */
export default function AgencyProfileForm({ profile, save, onSaved, onCancel }) {
    const [form, setForm] = useState(() => toForm(profile));
    const [errors, setErrors] = useState({});
    const formRef = useRef(null);

    const change = (name) => (value) => setForm((f) => ({ ...f, [name]: value }));

    // After a submit, fields shown as invalid are checked again when they lose focus.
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
            if (el) {
                el.focus();
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        });

    async function handleSubmit(event) {
        event.preventDefault();
        if (save.running) return;
        const found = validate(form);
        setErrors(found);
        if (Object.values(found).some(Boolean)) {
            focusFirstError();
            return;
        }
        const res = await save.run(toBody(form));
        if (res.ok) {
            onSaved(res.data);
            return;
        }
        focusFirstError();
    }

    const fieldError = (name) => errors[name] || save.fieldErrors[name] || null;
    const hasServerFieldErrors = ALL_FIELDS.some((k) => save.fieldErrors[k]);
    const formError = save.error && !(save.error.code === 'VALIDATION_FAILED' && hasServerFieldErrors) ? save.error : null;

    const field = (name) => ({
        name,
        value: form[name],
        onChange: change(name),
        onBlur: revalidateShown,
        error: fieldError(name),
    });

    const color = normalizeColor(form.brandColor);
    const colorValid = !isHexColor(color) && Boolean(color);

    return (
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
            <FormError error={formError} />

            <Card title="Company">
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label="Legal name" {...field('legalName')} maxLength={200} required className="sm:col-span-2" />
                    <TextField label="Trading name" {...field('tradingName')} maxLength={200} className="sm:col-span-2" />
                    <TextArea
                        label="Registered address"
                        {...field('registeredAddress')}
                        maxLength={500}
                        rows={3}
                        required
                        className="sm:col-span-2"
                    />
                    <CountrySelect label="Country" {...field('country')} required className="sm:col-span-2" />
                    <TextField label="Company registration number" {...field('companyRegistrationNumber')} maxLength={50} />
                    <TextField label="Tax registration number" {...field('taxRegistrationNumber')} maxLength={50} />
                </div>
            </Card>

            <Card title="Contact">
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                        label="Email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        {...field('contactEmail')}
                        maxLength={254}
                    />
                    <TextField label="Phone" type="tel" inputMode="tel" autoComplete="tel" {...field('contactPhone')} maxLength={30} />
                </div>
            </Card>

            <Card title="Bank details for client payments">
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label="Bank name" {...field('bank.bankName')} maxLength={100} />
                    <TextField label="Account name" {...field('bank.accountName')} maxLength={100} />
                    <TextField
                        label="Account number or IBAN"
                        {...field('bank.accountNumber')}
                        maxLength={50}
                        autoComplete="off"
                    />
                    <TextField
                        label="SWIFT code"
                        {...field('bank.swiftCode')}
                        maxLength={11}
                        autoComplete="off"
                        autoCapitalize="characters"
                        hint="8 or 11 letters and digits."
                    />
                </div>
            </Card>

            <Card title="Branding">
                <div className="flex items-start gap-3">
                    <TextField
                        label="Brand color"
                        {...field('brandColor')}
                        maxLength={7}
                        placeholder="#1E40AF"
                        autoComplete="off"
                        autoCapitalize="characters"
                        hint="A hex color like #1E40AF. Used on invoices."
                        className="min-w-0 flex-1"
                    />
                    <div className="mt-6 flex h-11 shrink-0 items-center gap-2">
                        <ColorSwatch color={colorValid ? color : null} />
                        <input
                            type="color"
                            aria-label="Pick the brand color"
                            value={colorValid ? color.toLowerCase() : '#000000'}
                            onChange={(e) => change('brandColor')(e.target.value.toUpperCase())}
                            className="h-11 w-11 cursor-pointer rounded-md border border-line bg-surface p-1"
                        />
                    </div>
                </div>
            </Card>

            <Card title="Invoice settings">
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                        label="Invoice number prefix"
                        {...field('invoicePrefix')}
                        maxLength={20}
                        autoComplete="off"
                        required
                        hint="Letters, digits and - / _ . #"
                    />
                    <TextField
                        label="Next invoice number"
                        {...field('nextInvoiceNumber')}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={9}
                        required
                        hint="The next issued invoice gets this number."
                    />
                    <TextField
                        label="Default payment terms"
                        {...field('defaultPaymentTermsDays')}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={3}
                        suffix="days"
                        required
                    />
                    <TextArea
                        label="Footer note"
                        {...field('invoiceFooterNote')}
                        maxLength={1000}
                        rows={3}
                        hint="Shown at the bottom of every invoice."
                        className="sm:col-span-2"
                    />
                </div>
            </Card>

            <FormActions submitLabel="Save" submitting={save.running} onCancel={onCancel} />
        </form>
    );
}
