import { useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { getEmployee } from '../api/employees.js';
import { createSalary } from '../api/salaries.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import SalaryForm, { EMPTY_SALARY_FORM } from '../components/salary/SalaryForm.jsx';
import { rememberSavedSalary } from '../components/salary/savedSalaries.js';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';

const CURRENCY_RE = /^[A-Z]{3}$/;

/**
 * Add salary (F-18, /employees/:employeeId/salaries/new). Online only.
 * Loads the employee (the same GET as the details screen, so it shows offline from the cache with Save
 * disabled) for the header subtitle and the not-found state. The currency starts from the `defaultCurrency`
 * the salary section passes in the link state (F-19: the latest entry's currency), else empty.
 * After saving: back to the employee details screen with the toast "Salary added".
 */
export default function SalaryNewPage() {
    const { employeeId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();
    const detailsPath = `/employees/${encodeURIComponent(employeeId)}`;
    const linkState = location.state || {};
    const defaultCurrency = CURRENCY_RE.test(linkState.defaultCurrency || '') ? linkState.defaultCurrency : '';

    // One id per visit, so a retry after a lost response returns the entry already created (200).
    const idRef = useRef(null);
    if (!idRef.current) idRef.current = crypto.randomUUID();

    const resource = useResource(({ signal }) => getEmployee(employeeId, { signal }), [employeeId]);
    const employee = resource.status === 'loaded' ? resource.data : null;
    const create = useMutation((body) => createSalary(employeeId, { id: idRef.current, ...body }));

    // Opened from the details screen: step back to it, so history does not hold details twice.
    // Opened by a link or a refresh: replace this screen with the details screen.
    function leave() {
        if (linkState.fromDetails) navigate(-1);
        else navigate(detailsPath, { replace: true });
    }

    async function handleSubmit(body) {
        const res = await create.run(body);
        if (res.ok) {
            rememberSavedSalary({ id: idRef.current, employeeId, ...body, note: body.note ?? null, ...(res.data || {}) });
            toast.show('Salary added');
            leave();
        }
        return res;
    }

    return (
        <>
            <PageHeader title="Add salary" subtitle={employee ? employee.fullName : undefined} backTo={detailsPath} />
            <PageContent narrow>
                <ResourceView
                    resource={resource}
                    skeleton={<Skeleton variant="detail" />}
                    notFoundTitle="Employee not found"
                    notFoundMessage="Check the link, or find the employee in the list."
                    notFoundAction={
                        <Button variant="secondary" to="/employees">
                            Back to employees
                        </Button>
                    }
                >
                    {() => (
                        <SalaryForm
                            initialValues={{ ...EMPTY_SALARY_FORM, currency: defaultCurrency }}
                            save={create}
                            onSubmit={handleSubmit}
                            submitLabel="Add salary"
                            onCancel={leave}
                        />
                    )}
                </ResourceView>
            </PageContent>
        </>
    );
}
