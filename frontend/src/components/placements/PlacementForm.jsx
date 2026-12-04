import { useRef, useState } from 'react';
import { formatDate, todayIso } from '../../utils/format.js';
import { RATE_TYPE_LABELS } from '../../utils/placements.js';
import {
    firstError,
    isDateOnOrAfter,
    isDateOnOrBefore,
    isDecimalInRange,
    maxLength,
    required,
    requiredChoice,
} from '../../utils/validation.js';
import { contractDates } from '../contracts/contractList.js';
import DateField from '../form/DateField.jsx';
import FormActions from '../form/FormActions.jsx';
import FormError from '../form/FormError.jsx';
import MoneyField from '../form/MoneyField.jsx';
import SegmentedControl from '../form/SegmentedControl.jsx';
import TextField from '../form/TextField.jsx';
import Card from '../ui/Card.jsx';
import EmployeeSelect, { EMPLOYEE_STATUS } from './EmployeeSelect.jsx';

const FIELDS = ['employeeId', 'role', 'rateType', 'rateAmount', 'startDate', 'endDate'];

export const RATE_TYPE_OPTIONS = [
    { value: 'DAILY', label: RATE_TYPE_LABELS.DAILY },
    { value: 'MONTHLY', label: RATE_TYPE_LABELS.MONTHLY },
];

const MAX_RATE = 999999999.99;
const INACTIVE_MESSAGE = 'This employee is inactive. Choose an active employee.';
const OVERLAP_MESSAGE = 'This employee already has a placement on this contract for these dates';

/**
 * Server rejections shown on the employee field, and the form fields whose change clears each one
 * (the employee for all; the dates too for an overlap).
 */
const EMPLOYEE_REJECTIONS = {
    EMPLOYEE_INACTIVE: ['employeeId'],
    EMPLOYEE_NOT_FOUND: ['employeeId'],
    PLACEMENT_OVERLAP: ['employeeId', 'startDate', 'endDate'],
};

/** Start date default: the later of the contract start and today; the contract start if that is after its end. */
export function defaultStartDate(contract, today = todayIso()) {
    const start = contract.startDate || '';
    let date = start && start > today ? start : today;
    if (contract.endDate && date > contract.endDate) date = start || date;
    return date;
}

/** Empty onboard form (F-25) for a contract. Rate type defaults to Daily rate. */
export function emptyPlacementForm(contract, today = todayIso()) {
    return {
        employeeId: '',
        role: '',
        rateType: 'DAILY',
        rateAmount: '',
        startDate: defaultStartDate(contract, today),
        endDate: '',
    };
}

/** Form values from an API Placement (for F-26 edit). A missing end date becomes ''. */
export function placementToForm(placement) {
    return {
        employeeId: placement.employeeId || '',
        role: placement.role || '',
        rateType: placement.rateType || 'DAILY',
        rateAmount:
            placement.rateAmount === null || placement.rateAmount === undefined ? '' : String(placement.rateAmount),
        startDate: placement.startDate || '',
        endDate: placement.endDate || '',
    };
}

/**
 * Request body for POST /contracts/{contractId}/placements (without `id`). The role is trimmed and the rate is sent
 * as a JSON number. An empty end date is left out (the backend then uses the contract's end date, if any).
 */
export function placementFormToBody(form) {
    const body = {
        employeeId: form.employeeId,
        role: form.role.trim(),
        rateType: form.rateType,
        rateAmount: Number(form.rateAmount),
        startDate: form.startDate,
    };
    if (form.endDate) body.endDate = form.endDate;
    return body;
}

/**
 * Request body for PUT /contracts/placements/{placementId} (F-26): the editable fields only (no employeeId).
 * An empty end date is sent as null (the backend then uses the contract's end date, if any).
 */
export function placementFormToUpdateBody(form) {
    return {
        role: form.role.trim(),
        rateType: form.rateType,
        rateAmount: Number(form.rateAmount),
        startDate: form.startDate,
        endDate: form.endDate || null,
    };
}

function validate(form, employee, contract, { lockedEmployee }) {
    const cStart = contract.startDate;
    const cEnd = contract.endDate;
    return {
        employeeId: lockedEmployee
            ? null
            : firstError(
                  requiredChoice(form.employeeId, 'Employee'),
                  employee && employee.id === form.employeeId && employee.status !== EMPLOYEE_STATUS.ACTIVE
                      ? INACTIVE_MESSAGE
                      : null
              ),
        role: firstError(required(form.role, 'Role'), maxLength(form.role.trim(), 100, 'role')),
        rateType: requiredChoice(form.rateType, 'Rate type'),
        rateAmount: firstError(
            required(form.rateAmount, 'Rate'),
            isDecimalInRange(form.rateAmount, { min: 0, exclusiveMin: true }),
            isDecimalInRange(form.rateAmount, { max: MAX_RATE, message: 'Enter an amount of at most 999,999,999.99' })
        ),
        startDate: firstError(
            required(form.startDate, 'Start date'),
            isDateOnOrAfter(form.startDate, cStart, `Start date can't be before the contract start (${formatDate(cStart)})`),
            isDateOnOrBefore(form.startDate, cEnd, `Start date can't be after the contract end (${formatDate(cEnd)})`)
        ),
        endDate: firstError(
            isDateOnOrAfter(form.endDate, form.startDate),
            isDateOnOrBefore(form.endDate, cEnd, `End date can't be after the contract end (${formatDate(cEnd)})`)
        ),
    };
}

/** Dates of the placements a PLACEMENT_OVERLAP names (details [{ field: 'placements', message: <id> }]). */
function overlapDates(error, placements) {
    const ids = new Set(
        ((error && Array.isArray(error.details) && error.details) || [])
            .filter((d) => d && d.field === 'placements' && d.message)
            .map((d) => String(d.message))
    );
    return (placements || []).filter((p) => ids.has(String(p.id))).map((p) => contractDates(p));
}

/** Banner text for errors that are not shown on a field. */
function defaultErrorText(error, contract) {
    switch (error && error.code) {
        case 'CONTRACT_ENDED':
            return "This contract has ended. It can't get new placements.";
        case 'PLACEMENT_OUTSIDE_CONTRACT':
            return `The placement must be within the contract dates (${contractDates(contract)}). The contract may have changed: go back to it to check its dates.`;
        case 'CONTRACT_NOT_FOUND':
            return 'This contract no longer exists.';
        default:
            return null;
    }
}

/** Rate field hint: "Per day, in SAR (the client's billing currency)." */
function rateHint(rateType, currency) {
    const per = rateType === 'MONTHLY' ? 'Per month' : 'Per day';
    return currency ? `${per}, in ${currency} (the client's billing currency).` : `${per}, in the client's billing currency.`;
}

/**
 * Placement form: onboard an employee (F-25); built so edit placement (F-26) can reuse it.
 *
 *   contract        the ContractDetails the placement belongs to ({ startDate, endDate, currency, placements }).
 *                   Its dates bound the placement; its currency is the rate's currency.
 *   initialValues   emptyPlacementForm(contract) (new) or placementToForm(placement) (edit)
 *   save            the page's useMutation() result (running, error, fieldErrors)
 *   onSubmit        async (body) => save.run(...)'s result ({ ok, data | error }); called only when the form is valid
 *   submitLabel, cancelTo
 *   For edit (F-26):
 *   lockedEmployee  { name, code }: the employee is shown read-only instead of EmployeeSelect
 *   placementId     the placement being edited, left out of "on this contract" hints and overlap names
 *   toBody          form -> request body (default placementFormToBody, the create body)
 *   endDateHint     overrides the hint under the end date
 *   describeError   (error) -> banner text, or null for the form's default text / the error's own message
 *   extraActions    a node shown on the left of Save / Cancel (F-26: "End placement")
 *   With lockedEmployee, a 409 PLACEMENT_OVERLAP is shown in the banner (the read-only employee field shows no error).
 *
 * - Employee: EmployeeSelect, Active employees only. Each row shows the employee's existing dates on this contract.
 * - Rate type: Daily rate or Monthly rate (default Daily). Rate: > 0, at most 2 decimals, in the contract currency.
 * - Start date: required, not before the contract start, not after its end. End date: optional, not before the
 *   start, not after the contract end. (min and max on the date inputs do not stop typed dates, so this is checked.)
 * - Checked on submit, then on blur for fields already shown as invalid. Focus goes to the first error.
 * - 409 PLACEMENT_OVERLAP shows on the employee field until the employee or a date changes; 409 EMPLOYEE_INACTIVE
 *   and 404 EMPLOYEE_NOT_FOUND until the employee changes. VALIDATION_FAILED details show on their field until it
 *   changes. Other errors (CONTRACT_ENDED, PLACEMENT_OUTSIDE_CONTRACT, offline, ...) go in the banner.
 */
export default function PlacementForm({
    contract,
    initialValues,
    initialEmployee = null,
    save,
    onSubmit,
    submitLabel = 'Save',
    cancelTo,
    lockedEmployee = null,
    placementId = null,
    toBody = placementFormToBody,
    endDateHint,
    describeError,
    extraActions,
}) {
    const [form, setForm] = useState(initialValues);
    const [employee, setEmployee] = useState(initialEmployee);
    const [errors, setErrors] = useState({});
    // Fields changed since the last submit: their server errors are hidden.
    const [changed, setChanged] = useState({});
    // The last server rejection shown on the employee field: { code, error }.
    const [rejection, setRejection] = useState(null);
    const formRef = useRef(null);
    const rules = { lockedEmployee };
    const others = (contract.placements || []).filter((p) => p.id !== placementId);
    const currency = contract.currency || null;

    const setField = (name, value) => {
        setForm((f) => ({ ...f, [name]: value }));
        setChanged((c) => (c[name] ? c : { ...c, [name]: true }));
    };
    const change = (name) => (value) => setField(name, value);

    const changeEmployee = (value, _event, chosen) => {
        setField('employeeId', value);
        setEmployee(chosen || null);
        setErrors((prev) =>
            prev.employeeId
                ? { ...prev, employeeId: validate({ ...form, employeeId: value }, chosen, contract, rules).employeeId }
                : prev
        );
    };

    const revalidateShown = () =>
        setErrors((prev) => {
            const all = validate(form, employee, contract, rules);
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
        const found = validate(form, employee, contract, rules);
        setErrors(found);
        if (Object.values(found).some(Boolean)) {
            focusFirstError();
            return;
        }

        setChanged({});
        setRejection(null);
        const res = await onSubmit(toBody(form));
        if (!res || res.ok) return;
        const code = res.error && res.error.code;
        if (EMPLOYEE_REJECTIONS[code]) setRejection({ code, error: res.error });
        focusFirstError();
    }

    // A server rejection of the employee stays until one of its fields changes.
    const rejectionActive = rejection && !EMPLOYEE_REJECTIONS[rejection.code].some((name) => changed[name]);
    let employeeServerError = null;
    if (rejectionActive) {
        if (rejection.code === 'PLACEMENT_OVERLAP') {
            const dates = overlapDates(rejection.error, others);
            employeeServerError = dates.length ? `${OVERLAP_MESSAGE} (${dates.join(', ')}).` : `${OVERLAP_MESSAGE}.`;
            if (lockedEmployee) employeeServerError += ' Change the dates so they do not overlap.';
        } else if (rejection.code === 'EMPLOYEE_INACTIVE') {
            employeeServerError = INACTIVE_MESSAGE;
        } else {
            employeeServerError = 'This employee no longer exists. Choose another employee.';
        }
    }

    const serverFieldError = (name) => (changed[name] ? null : save.fieldErrors[name] || null);
    const fieldError = (name) =>
        errors[name] || serverFieldError(name) || (name === 'employeeId' && !lockedEmployee ? employeeServerError : null);
    const hasServerFieldErrors = FIELDS.some((name) => save.fieldErrors[name]);
    const errorCode = save.error && save.error.code;
    const showFormError =
        save.error && !EMPLOYEE_REJECTIONS[errorCode] && !(errorCode === 'VALIDATION_FAILED' && hasServerFieldErrors);
    let formError = showFormError
        ? (describeError && describeError(save.error)) || defaultErrorText(save.error, contract) || save.error
        : null;
    // A locked employee field cannot show the rejection, so it goes in the banner.
    if (lockedEmployee && employeeServerError) formError = employeeServerError;

    const field = (name) => ({
        name,
        value: form[name],
        onChange: change(name),
        onBlur: revalidateShown,
        error: fieldError(name),
    });

    // "On this contract: 2026-02-01 → open" under each employee who already has placements here.
    const describeEmployee = (e) => {
        const dates = others.filter((p) => p.employeeId === e.id).map((p) => contractDates(p));
        return dates.length ? `On this contract: ${dates.join(', ')}` : null;
    };

    const cEnd = contract.endDate || '';
    const defaultEndHint = cEnd
        ? `Leave empty to end with the contract (${formatDate(cEnd)}).`
        : 'Leave empty if the placement has no end date yet.';

    return (
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
            <FormError error={formError} />

            <Card>
                <div className="space-y-4">
                    <p className="text-sm text-ink-muted">
                        Contract dates: <span className="tabular-nums">{contractDates(contract)}</span>.
                        {currency ? ` Rates are in ${currency}, the client's billing currency.` : ''}
                    </p>
                    {lockedEmployee ? (
                        <TextField
                            label="Employee"
                            name="employeeName"
                            value={[lockedEmployee.name || 'Unknown employee', lockedEmployee.code].filter(Boolean).join(' · ')}
                            disabled
                            hint="The employee can't be changed."
                        />
                    ) : (
                        <EmployeeSelect
                            label="Employee"
                            name="employeeId"
                            value={form.employeeId}
                            onChange={changeEmployee}
                            onBlur={revalidateShown}
                            error={fieldError('employeeId')}
                            hint="Only active employees can be placed."
                            describe={describeEmployee}
                            required
                        />
                    )}
                    <TextField
                        label="Role"
                        {...field('role')}
                        hint="The role at this client, e.g. Site engineer."
                        autoComplete="off"
                        maxLength={100}
                        required
                    />
                </div>
            </Card>

            <Card>
                <div className="space-y-4">
                    <fieldset>
                        <legend className="mb-1 block text-sm font-medium text-ink">
                            Rate type
                            <span aria-hidden="true" className="text-danger-600">
                                {' '}
                                *
                            </span>
                        </legend>
                        <SegmentedControl
                            label="Rate type"
                            options={RATE_TYPE_OPTIONS}
                            value={form.rateType}
                            onChange={change('rateType')}
                            className="w-full sm:w-auto"
                        />
                        {fieldError('rateType') && <p className="mt-1 text-sm text-danger-700">{fieldError('rateType')}</p>}
                    </fieldset>
                    <MoneyField
                        label="Rate"
                        {...field('rateAmount')}
                        currency={currency}
                        hint={rateHint(form.rateType, currency)}
                        required
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <DateField
                            label="Start date"
                            {...field('startDate')}
                            min={contract.startDate || undefined}
                            max={cEnd || undefined}
                            required
                        />
                        <DateField
                            label="End date"
                            {...field('endDate')}
                            min={form.startDate || contract.startDate || undefined}
                            max={cEnd || undefined}
                            hint={endDateHint || defaultEndHint}
                        />
                    </div>
                </div>
            </Card>

            <FormActions submitLabel={submitLabel} submitting={save.running} cancelTo={cancelTo} extra={extraActions} />
        </form>
    );
}
