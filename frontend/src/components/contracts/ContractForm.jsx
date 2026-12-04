import { useRef, useState } from 'react';
import ClientSelect from '../clients/ClientSelect.jsx';
import { CLIENT_STATUS } from '../clients/clientList.js';
import DateField from '../form/DateField.jsx';
import FormActions from '../form/FormActions.jsx';
import FormError from '../form/FormError.jsx';
import TextArea from '../form/TextArea.jsx';
import TextField from '../form/TextField.jsx';
import Card from '../ui/Card.jsx';
import { firstError, isDateOnOrAfter, maxLength, required, requiredChoice } from '../../utils/validation.js';
import WeekdayPicker, { DEFAULT_WEEKLY_OFF_DAYS, WEEKDAYS, sortWeekdays } from './WeekdayPicker.jsx';

const FIELDS = ['clientId', 'reference', 'startDate', 'endDate', 'weeklyOffDays', 'notes'];

const ARCHIVED_MESSAGE = 'This client is archived. Choose an active client.';

// Server errors about the chosen client, shown on the client field until another client is chosen.
const CLIENT_ERROR_MESSAGES = {
    CLIENT_ARCHIVED: ARCHIVED_MESSAGE,
    CLIENT_NOT_FOUND: 'This client no longer exists. Choose another client.',
};

/** Empty new-contract form. Weekly off days default to Saturday and Sunday. */
export function emptyContractForm({ clientId = '' } = {}) {
    return {
        clientId,
        reference: '',
        startDate: '',
        endDate: '',
        weeklyOffDays: [...DEFAULT_WEEKLY_OFF_DAYS],
        notes: '',
    };
}

/**
 * Request body for POST /contracts (without `id`). Text is trimmed; an empty end date or notes is left out.
 * Weekly off days are always sent (Monday first), so "no off days" is sent as [] and not replaced by the default.
 */
export function contractFormToBody(form) {
    const body = {
        clientId: form.clientId,
        reference: form.reference.trim(),
        startDate: form.startDate,
        weeklyOffDays: sortWeekdays(form.weeklyOffDays),
    };
    if (form.endDate) body.endDate = form.endDate;
    const notes = form.notes.trim();
    if (notes) body.notes = notes;
    return body;
}

/** Edit form values from an API Contract (F-24). Missing end date and notes become ''. */
export function contractToForm(contract) {
    return {
        clientId: contract.clientId || '',
        reference: contract.reference || '',
        startDate: contract.startDate || '',
        endDate: contract.endDate || '',
        weeklyOffDays: sortWeekdays(contract.weeklyOffDays),
        notes: contract.notes || '',
    };
}

/**
 * Request body for PUT /contracts/{contractId} (F-24): a full replace of the editable fields. The client is not
 * sent (it cannot change). An empty end date or notes is sent as null, which clears it.
 */
export function contractFormToUpdateBody(form) {
    const notes = form.notes.trim();
    return {
        reference: form.reference.trim(),
        startDate: form.startDate,
        endDate: form.endDate || null,
        weeklyOffDays: sortWeekdays(form.weeklyOffDays),
        notes: notes || null,
    };
}

function validate(form, client, { lockedClient = null, endDateRequired = false } = {}) {
    return {
        clientId: lockedClient
            ? null
            : firstError(
                  requiredChoice(form.clientId, 'Client'),
                  client && client.id === form.clientId && client.status === CLIENT_STATUS.ARCHIVED ? ARCHIVED_MESSAGE : null
              ),
        reference: firstError(required(form.reference, 'Reference'), maxLength(form.reference.trim(), 100, 'reference')),
        startDate: required(form.startDate, 'Start date'),
        endDate: firstError(
            endDateRequired ? required(form.endDate, 'End date') : null,
            isDateOnOrAfter(form.endDate, form.startDate)
        ),
        weeklyOffDays: form.weeklyOffDays.length >= WEEKDAYS.length ? 'Leave at least one working day' : null,
        notes: maxLength(form.notes.trim(), 2000, 'notes'),
    };
}

/**
 * Contract form: new contract (F-21) and edit contract (F-24).
 *
 *   initialValues  emptyContractForm({ clientId }) (new) or contractToForm(contract) (edit)
 *   initialClient  the preset client ({ id, companyName, billingCurrency, status }) or null
 *   save           the page's useMutation() result (running, error, fieldErrors)
 *   onSubmit       async (body) => save.run(...)'s result ({ ok, data | error }); called only when the form is valid
 *   submitLabel, cancelTo
 *   Edit only (F-24):
 *   lockedClient   { name, currency }: the client is shown read-only (it cannot change) instead of ClientSelect
 *   toBody         form -> request body (default contractFormToBody; edit passes contractFormToUpdateBody)
 *   endDateRequired  the end date cannot be cleared (an Ended contract keeps its end date)
 *   endDateHint, weeklyOffDaysHint  override the hints under those fields
 *   describeError  (error) -> text for the banner, or null to show the error's own message
 *
 * - Client: ClientSelect, Active clients only. Once chosen, the hint shows "Bills in SGD" (the client's billing
 *   currency, which the contract bills in).
 * - Checked on submit, then on blur for fields already shown as invalid. Focus goes to the first error.
 * - 404 CLIENT_NOT_FOUND and 409 CLIENT_ARCHIVED show on the client field until another client is chosen.
 * - Server field errors (VALIDATION_FAILED details) show on their field until it changes. Other errors go in the banner.
 */
export default function ContractForm({
    initialValues,
    initialClient = null,
    save,
    onSubmit,
    submitLabel = 'Save',
    cancelTo,
    lockedClient = null,
    toBody = contractFormToBody,
    endDateRequired = false,
    endDateHint = 'Leave empty for an open-ended contract.',
    weeklyOffDaysHint = 'The days off at this client each week.',
    describeError,
}) {
    const [form, setForm] = useState(initialValues);
    const [client, setClient] = useState(initialClient);
    const [errors, setErrors] = useState({});
    // Fields changed since the last submit: their server field errors are hidden.
    const [changed, setChanged] = useState({});
    // { id, code } of a client the server rejected in this visit.
    const [rejectedClient, setRejectedClient] = useState(null);
    const formRef = useRef(null);
    const rules = { lockedClient, endDateRequired };

    const setField = (name, value) => {
        setForm((f) => ({ ...f, [name]: value }));
        setChanged((c) => (c[name] ? c : { ...c, [name]: true }));
    };
    const change = (name) => (value) => setField(name, value);

    const changeClient = (value, _event, chosen) => {
        setField('clientId', value);
        setClient(chosen || null);
        setErrors((prev) =>
            prev.clientId ? { ...prev, clientId: validate({ ...form, clientId: value }, chosen, rules).clientId } : prev
        );
    };

    const revalidateShown = () =>
        setErrors((prev) => {
            const all = validate(form, client, rules);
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
        const found = validate(form, client, rules);
        setErrors(found);
        if (Object.values(found).some(Boolean)) {
            focusFirstError();
            return;
        }

        setChanged({});
        const res = await onSubmit(toBody(form));
        if (!res || res.ok) return;
        const code = res.error && res.error.code;
        if (CLIENT_ERROR_MESSAGES[code]) setRejectedClient({ id: form.clientId, code });
        focusFirstError();
    }

    const clientServerError =
        rejectedClient && rejectedClient.id === form.clientId ? CLIENT_ERROR_MESSAGES[rejectedClient.code] : null;
    const serverFieldError = (name) => (changed[name] ? null : save.fieldErrors[name] || null);
    const fieldError = (name) => errors[name] || serverFieldError(name) || (name === 'clientId' ? clientServerError : null);
    const hasServerFieldErrors = FIELDS.some((name) => save.fieldErrors[name]);
    const errorCode = save.error && save.error.code;
    const showFormError =
        save.error && !CLIENT_ERROR_MESSAGES[errorCode] && !(errorCode === 'VALIDATION_FAILED' && hasServerFieldErrors);
    const formError = showFormError ? (describeError && describeError(save.error)) || save.error : null;

    const field = (name) => ({
        name,
        value: form[name],
        onChange: change(name),
        onBlur: revalidateShown,
        error: fieldError(name),
    });

    const currency = client && client.id === form.clientId ? client.billingCurrency : null;

    return (
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
            <FormError error={formError} />

            <Card>
                <div className="space-y-4">
                    {lockedClient ? (
                        <TextField
                            label="Client"
                            name="clientName"
                            value={lockedClient.name || 'Unknown client'}
                            disabled
                            hint={[lockedClient.currency && `Bills in ${lockedClient.currency}.`, "The client can't be changed."]
                                .filter(Boolean)
                                .join(' ')}
                        />
                    ) : (
                        <ClientSelect
                            label="Client"
                            name="clientId"
                            value={form.clientId}
                            onChange={changeClient}
                            onBlur={revalidateShown}
                            error={fieldError('clientId')}
                            hint={currency ? `Bills in ${currency}` : "The contract bills in the client's billing currency."}
                            required
                        />
                    )}
                    <TextField
                        label="Reference"
                        {...field('reference')}
                        hint="A contract number or short title, e.g. MSA-2026-01."
                        autoComplete="off"
                        maxLength={100}
                        required
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <DateField label="Start date" {...field('startDate')} required />
                        <DateField
                            label="End date"
                            {...field('endDate')}
                            min={form.startDate || undefined}
                            hint={endDateHint}
                            required={endDateRequired}
                        />
                    </div>
                    <WeekdayPicker
                        label="Weekly off days"
                        value={form.weeklyOffDays}
                        onChange={change('weeklyOffDays')}
                        error={fieldError('weeklyOffDays')}
                        hint={weeklyOffDaysHint}
                    />
                </div>
            </Card>

            <Card>
                <TextArea label="Notes" {...field('notes')} rows={4} maxLength={2000} />
            </Card>

            <FormActions submitLabel={submitLabel} submitting={save.running} cancelTo={cancelTo} />
        </form>
    );
}
