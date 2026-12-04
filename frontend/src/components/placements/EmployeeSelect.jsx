import { Check, ChevronDown, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { listEmployees } from '../../api/employees.js';
import useResource from '../../hooks/useResource.js';
import Field, { inputClasses } from '../form/Field.jsx';
import SearchField from '../form/SearchField.jsx';
import Button from '../ui/Button.jsx';
import ListItem from '../ui/ListItem.jsx';
import Sheet from '../ui/Sheet.jsx';

/** Employee status values from the API. */
export const EMPLOYEE_STATUS = { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' };

/** Same order as the Employees list: full name case-insensitively, then id. */
function byName(a, b) {
    const name = (a.fullName || '').localeCompare(b.fullName || '', undefined, { sensitivity: 'base' });
    return name || String(a.id).localeCompare(String(b.id));
}

/** Case-insensitive, trimmed match on name or employee code. */
function matches(employee, term) {
    if (!term) return true;
    return (
        (employee.fullName || '').toLowerCase().includes(term) ||
        (employee.employeeCode || '').toLowerCase().includes(term)
    );
}

/** "EMP-014 · Site Engineer" */
const employeeSubtitle = (e) => [e.employeeCode, e.jobTitle].filter(Boolean).join(' · ');

/**
 * Employee picker (P-06; used by F-25 onboard). Lists only Active employees, in a searchable Sheet.
 * Loads its own data with listEmployees() (GET /employees?status=ALL&limit=500 through client.requestAllPages),
 * the same cached request as the Employees list, and filters to Active on the device. So it works offline once
 * the employee list has been loaded online.
 *
 * Props:
 *   value      employee id, or '' for none
 *   onChange   onChange(value, event, employee): `employee` is the chosen EmployeeSummary
 *              ({ id, fullName, employeeCode, jobTitle, countryOfWork, status })
 *   label (default "Employee"), error, hint, name, required, disabled, onBlur
 *   placeholder  text when nothing is chosen (default "Choose an employee")
 *   describe   optional (employee) -> extra line on that employee's row (e.g. their dates on this contract)
 * A chosen employee who is no longer Active (or not in the list) stays shown, marked "(inactive)", but cannot be
 * chosen again; the form decides what to say about it.
 */
export default function EmployeeSelect({
    value,
    onChange,
    onBlur,
    label = 'Employee',
    error,
    hint,
    name,
    required = false,
    disabled = false,
    placeholder = 'Choose an employee',
    describe,
}) {
    const resource = useResource(({ signal }) => listEmployees({ signal }), []);
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');

    const all = useMemo(() => {
        const items = (resource.data && resource.data.items) || [];
        return [...items].sort(byName);
    }, [resource.data]);
    const active = useMemo(() => all.filter((e) => e.status === EMPLOYEE_STATUS.ACTIVE), [all]);
    const term = query.trim().toLowerCase();
    const shown = useMemo(() => active.filter((e) => matches(e, term)), [active, term]);

    const { status: loadStatus, reload } = resource;
    const loaded = loadStatus === 'loaded';
    const selected = value ? all.find((e) => e.id === value) || null : null;

    let stateHint = null;
    if (loadStatus === 'unavailable') stateHint = 'Employees are not available offline. Open Employees once while online.';
    else if (loadStatus === 'error') stateHint = 'Could not load employees.';
    else if (loaded && active.length === 0) stateHint = 'No active employees yet. Add or reactivate an employee first.';

    let text = placeholder;
    if (selected) {
        const inactive = selected.status !== EMPLOYEE_STATUS.ACTIVE ? ' (inactive)' : '';
        text = `${selected.fullName || 'Unknown employee'}${selected.employeeCode ? ` · ${selected.employeeCode}` : ''}${inactive}`;
    } else if (!loaded) {
        text = loadStatus === 'loading' ? 'Loading employees…' : 'Employees not loaded';
    }

    const blocked = disabled || !loaded || active.length === 0;

    const choose = (employee, event) => {
        setOpen(false);
        setQuery('');
        if (onChange && employee.id !== value) onChange(employee.id, event, employee);
    };

    return (
        <div>
            <Field label={label} hint={stateHint || hint} error={error} required={required}>
                {({ inputId, describedBy, invalid }) => (
                    <button
                        id={inputId}
                        name={name}
                        type="button"
                        onClick={() => setOpen(true)}
                        onBlur={onBlur}
                        disabled={blocked}
                        aria-haspopup="dialog"
                        aria-invalid={invalid || undefined}
                        aria-describedby={describedBy}
                        className={inputClasses(invalid, 'flex items-center gap-2 pr-2 text-left')}
                    >
                        <span className={`min-w-0 flex-1 truncate ${selected ? 'text-ink' : 'text-ink-muted'}`}>{text}</span>
                        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-muted" />
                    </button>
                )}
            </Field>
            {(loadStatus === 'unavailable' || loadStatus === 'error') && (
                <Button size="sm" variant="ghost" onClick={reload} className="mt-1">
                    Retry
                </Button>
            )}

            <Sheet
                open={open}
                onClose={() => {
                    setOpen(false);
                    setQuery('');
                }}
                title="Choose an employee"
            >
                <div className="space-y-3">
                    <SearchField value={query} onChange={setQuery} placeholder="Search by name or code" />
                    <p className="text-sm text-ink-muted">
                        {term
                            ? `${shown.length} of ${active.length} active ${active.length === 1 ? 'employee' : 'employees'}`
                            : `${active.length} active ${active.length === 1 ? 'employee' : 'employees'}. Inactive employees are not listed.`}
                    </p>
                    {shown.length === 0 ? (
                        <div className="flex flex-col items-center gap-3 py-6 text-center text-sm text-ink-muted">
                            <SearchX aria-hidden="true" className="h-6 w-6" />
                            <p>{term ? `No active employees match "${query.trim()}".` : 'No active employees yet.'}</p>
                            {term && (
                                <Button size="sm" variant="secondary" onClick={() => setQuery('')}>
                                    Clear search
                                </Button>
                            )}
                        </div>
                    ) : (
                        <ul className="-mx-4 divide-y divide-line border-y border-line">
                            {shown.map((e) => (
                                <ListItem
                                    key={e.id}
                                    title={e.fullName || 'Unknown employee'}
                                    subtitle={employeeSubtitle(e) || undefined}
                                    meta={(describe && describe(e)) || undefined}
                                    trailing={
                                        e.id === value ? (
                                            <Check aria-label="Chosen" className="h-5 w-5 text-primary-600" />
                                        ) : undefined
                                    }
                                    onClick={(event) => choose(e, event)}
                                />
                            ))}
                        </ul>
                    )}
                </div>
            </Sheet>
        </div>
    );
}
