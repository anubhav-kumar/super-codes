import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../api/client.js';
import { getEmployee } from '../api/employees.js';
import { deleteSalary, listSalaries, updateSalary } from '../api/salaries.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import SalaryForm, { EMPTY_SALARY_FORM } from '../components/salary/SalaryForm.jsx';
import { mergeSavedSalaries, rememberDeletedSalary, rememberSavedSalary } from '../components/salary/savedSalaries.js';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import useMutation from '../hooks/useMutation.js';
import useOnlineStatus from '../hooks/useOnlineStatus.js';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';

const DELETE_OFFLINE_HINT = 'Connect to the internet to delete this salary entry.';

/** Salary -> form values (strings). */
function salaryToForm(salary) {
    return {
        ...EMPTY_SALARY_FORM,
        amount: salary.amount === null || salary.amount === undefined ? '' : String(salary.amount),
        currency: salary.currency || '',
        effectiveFrom: salary.effectiveFrom || '',
        note: salary.note || '',
    };
}

/**
 * The entry from the employee's salary list. The API has no GET for one entry, so this reads
 * GET /salaries?employeeId= (the same request as the salary section, so it works offline from the cache) with
 * this device's recent changes applied (savedSalaries.js), and answers 404 when the entry is not there.
 */
async function loadSalary(employeeId, salaryId, { signal }) {
    const res = await listSalaries(employeeId, { signal });
    const items = mergeSavedSalaries(employeeId, res.data && res.data.items);
    const wanted = String(salaryId).toLowerCase();
    const salary = items.find((s) => String(s.id).toLowerCase() === wanted);
    if (!salary) throw new ApiError('Salary entry not found', { status: 404, code: 'SALARY_NOT_FOUND' });
    return { ...res, data: salary };
}

/**
 * Edit salary (F-20, /employees/:employeeId/salaries/:salaryId/edit). Online only.
 * Opened from a row of the salary section. The shared SalaryForm with the same checks as adding; Save sends a full
 * replace with PUT (an empty note clears it). "Delete" asks "Delete this salary entry? This can't be undone." and
 * sends DELETE. Opened offline, an entry read before shows from the cache with Save and Delete disabled.
 * The list behind the section lags about a second, so the PUT response and the 204 are remembered
 * (savedSalaries.js) and the section shows them at once. Both return to the employee with a toast.
 */
export default function SalaryEditPage() {
    const { employeeId, salaryId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();
    const { online } = useOnlineStatus();
    const detailsPath = `/employees/${encodeURIComponent(employeeId)}`;
    const [confirmOpen, setConfirmOpen] = useState(false);

    const employeeResource = useResource(({ signal }) => getEmployee(employeeId, { signal }), [employeeId]);
    const employee = employeeResource.status === 'loaded' ? employeeResource.data : null;
    const resource = useResource((opts) => loadSalary(employeeId, salaryId, opts), [employeeId, salaryId]);
    const salary = resource.status === 'loaded' ? resource.data : null;

    const save = useMutation((body) => updateSalary(salaryId, body));
    const remove = useMutation(() => deleteSalary(salaryId));

    // Opened from the details screen: step back to it, so history does not hold details twice.
    // Opened by a link or a refresh: replace this screen with the details screen.
    function leave() {
        if (location.state && location.state.fromDetails) navigate(-1);
        else navigate(detailsPath, { replace: true });
    }

    async function handleSubmit(body) {
        const res = await save.run(body);
        if (res.ok) {
            rememberSavedSalary({ ...salary, ...body, note: body.note ?? null, ...(res.data || {}) });
            toast.show('Saved');
            leave();
        }
        return res;
    }

    function openConfirm() {
        remove.reset();
        setConfirmOpen(true);
    }

    function closeConfirm() {
        if (!remove.running) setConfirmOpen(false);
    }

    async function confirmDelete() {
        const res = await remove.run();
        if (!res.ok) return;
        rememberDeletedSalary(salary.employeeId || employeeId, salary.id);
        setConfirmOpen(false);
        toast.show('Salary entry deleted');
        leave();
    }

    const deleteAction = (
        <div className="space-y-1">
            <Button
                type="button"
                variant="danger"
                icon={Trash2}
                onClick={openConfirm}
                disabled={!online || save.running}
                fullWidth
            >
                Delete
            </Button>
            {!online && <p className="text-xs text-ink-muted">{DELETE_OFFLINE_HINT}</p>}
        </div>
    );

    return (
        <>
            <PageHeader title="Edit salary" subtitle={employee ? employee.fullName : undefined} backTo={detailsPath} />
            <PageContent narrow>
                <ResourceView
                    resource={resource}
                    skeleton={<Skeleton variant="detail" />}
                    notFoundTitle="Salary entry not found"
                    notFoundMessage="It may have been deleted. The employee's salary history shows every entry."
                    notFoundAction={
                        <Button variant="secondary" to={detailsPath}>
                            Back to employee
                        </Button>
                    }
                    unavailableMessage="Open this employee once while online to read the salary offline."
                >
                    {(data) => (
                        // The form reads its values once. A background reload does not overwrite what the user typed.
                        <SalaryForm
                            key={data.id}
                            initialValues={salaryToForm(data)}
                            save={save}
                            onSubmit={handleSubmit}
                            submitLabel="Save"
                            onCancel={leave}
                            extra={deleteAction}
                        />
                    )}
                </ResourceView>
            </PageContent>
            {salary && (
                <ConfirmDialog
                    open={confirmOpen}
                    title="Delete salary entry"
                    message="Delete this salary entry? This can't be undone."
                    confirmLabel="Delete"
                    tone="danger"
                    busy={remove.running}
                    error={remove.error}
                    confirmDisabled={!online}
                    onConfirm={confirmDelete}
                    onCancel={closeConfirm}
                >
                    {!online && <p className="text-xs text-ink-muted">{DELETE_OFFLINE_HINT}</p>}
                </ConfirmDialog>
            )}
        </>
    );
}
