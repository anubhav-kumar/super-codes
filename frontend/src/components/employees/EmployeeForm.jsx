import { useRef, useState } from 'react';
import CountrySelect from '../form/CountrySelect.jsx';
import DateField from '../form/DateField.jsx';
import FormActions from '../form/FormActions.jsx';
import FormError from '../form/FormError.jsx';
import TextArea from '../form/TextArea.jsx';
import TextField from '../form/TextField.jsx';
import Card from '../ui/Card.jsx';
import { firstError, isEmail, required, requiredChoice } from '../../utils/validation.js';

export const EMPLOYEE_CODE_TAKEN_MESSAGE = 'This employee code is already used';

const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const CODE_PATTERN_MESSAGE = 'Use letters, digits and . _ / - only, starting with a letter or digit';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Form values are strings; '' means not set. */
export const EMPTY_EMPLOYEE_FORM = {
    fullName: '',
    employeeCode: '',
    email: '',
    phone: '',
    nationality: '',
    jobTitle: '',
    countryOfWork: '',
    joinDate: '',
    bankName: '',
    accountName: '',
    accountNumber: '',
    notes: '',
};

/** Form field -> API field path (used to show the server's VALIDATION_FAILED details on their field). */
const API_PATHS = {
    fullName: 'fullName',
    employeeCode: 'employeeCode',
    email: 'email',
    phone: 'phone',
    nationality: 'nationality',
    jobTitle: 'jobTitle',
    countryOfWork: 'countryOfWork',
    joinDate: 'joinDate',
    bankName: 'bank.bankName',
    accountName: 'bank.accountName',
    accountNumber: 'bank.accountNumber',
    notes: 'notes',
};

/** Employee (API) -> form values. For the edit screen (F-11). */
export function employeeToForm(employee) {
    const e = employee || {};
    const bank = e.bank || {};
    const s = (v) => (v === null || v === undefined ? '' : String(v));
    return {
        fullName: s(e.fullName),
        employeeCode: s(e.employeeCode),
        email: s(e.email),
        phone: s(e.phone),
        nationality: s(e.nationality),
        jobTitle: s(e.jobTitle),
        countryOfWork: s(e.countryOfWork),
        joinDate: s(e.joinDate),
        bankName: s(bank.bankName),
        accountName: s(bank.accountName),
        accountNumber: s(bank.accountNumber),
        notes: s(e.notes),
    };
}

/**
 * Form values -> request body for POST /employees and PUT /employees/{id} (without `id`).
 * Text is trimmed (notes keep inner line breaks). Empty optional fields are left out, which also clears
 * them on PUT (full replace). `bank` is sent only when one of its fields is set.
 */
export function formToEmployeeBody(form) {
    const t = (v) => String(v || '').trim();
    const body = {
        fullName: t(form.fullName),
        employeeCode: t(form.employeeCode),
        countryOfWork: form.countryOfWork,
        jobTitle: t(form.jobTitle),
        joinDate: form.joinDate,
    };
    if (t(form.email)) body.email = t(form.email);
    if (t(form.phone)) body.phone = t(form.phone);
    if (form.nationality) body.nationality = form.nationality;
    const bank = {};
    if (t(form.bankName)) bank.bankName = t(form.bankName);
    if (t(form.accountName)) bank.accountName = t(form.accountName);
    if (t(form.accountNumber)) bank.accountNumber = t(form.accountNumber);
    if (Object.keys(bank).length > 0) body.bank = bank;
    if (t(form.notes)) body.notes = t(form.notes);
    return body;
}

/** The server compares codes case-insensitively. */
const normalizeCode = (code) => String(code || '').trim().toLowerCase();

function validate(form, takenCodes) {
    const code = form.employeeCode.trim();
    return {
        fullName: required(form.fullName, 'Full name'),
        employeeCode: firstError(
            required(code, 'Employee code'),
            code && !CODE_RE.test(code) ? CODE_PATTERN_MESSAGE : null,
            code && takenCodes.includes(normalizeCode(code)) ? EMPLOYEE_CODE_TAKEN_MESSAGE : null
        ),
        email: isEmail(form.email),
        jobTitle: required(form.jobTitle, 'Job title'),
        countryOfWork: requiredChoice(form.countryOfWork, 'Country of work'),
        joinDate: firstError(
            required(form.joinDate, 'Join date'),
            form.joinDate && !DATE_RE.test(form.joinDate) ? 'Enter a date like 2026-01-15' : null
        ),
    };
}

/**
 * Shared add and edit employee form (F-08, F-11): Personal, Job, Bank details for salary, Notes.
 * Status is not edited here.
 *
 *   <EmployeeForm initialValues={EMPTY_EMPLOYEE_FORM} save={create} onSubmit={(body) => create.run(...)} ... />
 *
 * - `save` is the page's useMutation() result (running, error, fieldErrors).
 * - `onSubmit(body)` gets the request body from formToEmployeeBody() and returns save.run()'s result
 *   ({ ok, data | error }). The page navigates on success.
 * - Checked on submit, then on blur for fields already shown as invalid. Focus goes to the first error.
 * - 409 EMPLOYEE_CODE_TAKEN shows "This employee code is already used" on the code field until the code changes.
 * - Server field errors show on their field until that field is changed. Other errors go in the banner.
 * - Cancel links to `cancelTo`, or calls `onCancel` when no `cancelTo` is given.
 */
export default function EmployeeForm({ initialValues = EMPTY_EMPLOYEE_FORM, save, onSubmit, submitLabel = 'Save', cancelTo, onCancel }) {
    const [form, setForm] = useState(initialValues);
    const [errors, setErrors] = useState({});
    // Codes the server rejected with EMPLOYEE_CODE_TAKEN in this visit.
    const [takenCodes, setTakenCodes] = useState([]);
    // Fields changed since the last submit: their server field errors are hidden.
    const [changed, setChanged] = useState({});
    const formRef = useRef(null);

    const change = (name) => (value) => {
        setForm((f) => ({ ...f, [name]: value }));
        setChanged((c) => (c[name] ? c : { ...c, [name]: true }));
    };

    const revalidateShown = () =>
        setErrors((prev) => {
            const all = validate(form, takenCodes);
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
        const found = validate(form, takenCodes);
        setErrors(found);
        if (Object.values(found).some(Boolean)) {
            focusFirstError();
            return;
        }

        setChanged({});
        const res = await onSubmit(formToEmployeeBody(form));
        if (!res || res.ok) return;
        if (res.error && res.error.code === 'EMPLOYEE_CODE_TAKEN') {
            const nextTaken = [...takenCodes, normalizeCode(form.employeeCode)];
            setTakenCodes(nextTaken);
            setErrors(validate(form, nextTaken));
        }
        focusFirstError();
    }

    const serverFieldError = (name) => (changed[name] ? null : save.fieldErrors[API_PATHS[name]] || null);
    const fieldError = (name) => errors[name] || serverFieldError(name);
    const hasServerFieldErrors = Object.values(API_PATHS).some((path) => save.fieldErrors[path]);
    const formError =
        save.error &&
        save.error.code !== 'EMPLOYEE_CODE_TAKEN' &&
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

            <Card title="Personal">
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                        {...field('fullName')}
                        label="Full name"
                        className="sm:col-span-2"
                        autoComplete="off"
                        maxLength={100}
                        required
                    />
                    <TextField
                        {...field('employeeCode')}
                        label="Employee code"
                        hint="For example EMP-014."
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={30}
                        required
                    />
                    <CountrySelect {...field('nationality')} label="Nationality" />
                    <TextField
                        {...field('email')}
                        label="Email"
                        type="email"
                        inputMode="email"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={254}
                    />
                    <TextField {...field('phone')} label="Phone" type="tel" inputMode="tel" autoComplete="off" maxLength={30} />
                </div>
            </Card>

            <Card title="Job">
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                        {...field('jobTitle')}
                        label="Job title"
                        className="sm:col-span-2"
                        autoComplete="off"
                        maxLength={100}
                        required
                    />
                    <CountrySelect {...field('countryOfWork')} label="Country of work" required />
                    <DateField {...field('joinDate')} label="Join date" required />
                </div>
            </Card>

            <Card title="Bank details for salary">
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField {...field('bankName')} label="Bank name" autoComplete="off" maxLength={100} />
                    <TextField {...field('accountName')} label="Account name" autoComplete="off" maxLength={100} />
                    <TextField
                        {...field('accountNumber')}
                        label="Account number or IBAN"
                        className="sm:col-span-2"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={50}
                    />
                </div>
            </Card>

            <Card title="Notes">
                <TextArea {...field('notes')} aria-label="Notes" rows={4} maxLength={2000} hint="Up to 2,000 characters." />
            </Card>

            <FormActions submitLabel={submitLabel} submitting={save.running} cancelTo={cancelTo} onCancel={onCancel} />
        </form>
    );
}
