import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { getEmployee, updateEmployee } from '../api/employees.js';
import EmployeeForm, { employeeToForm } from '../components/employees/EmployeeForm.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';

/**
 * Edit an employee (F-11, /employees/:employeeId/edit). Online only.
 * Loads the employee (the same GET as the details screen, so an employee opened before shows offline from
 * the cache, with Save disabled), fills the shared EmployeeForm and sends a full replace with PUT.
 * Status is not edited here. After saving: back to the details screen with the toast "Saved".
 */
export default function EmployeeEditPage() {
    const { employeeId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();
    const detailsPath = `/employees/${encodeURIComponent(employeeId)}`;

    const resource = useResource(({ signal }) => getEmployee(employeeId, { signal }), [employeeId]);
    const employee = resource.status === 'loaded' ? resource.data : null;
    const save = useMutation((body) => updateEmployee(employeeId, body));

    // Opened from the details screen: step back to it, so history does not hold details twice.
    // Opened by a link or a refresh: replace this screen with the details screen.
    function leave() {
        if (location.state && location.state.fromDetails) navigate(-1);
        else navigate(detailsPath, { replace: true });
    }

    async function handleSubmit(body) {
        const res = await save.run(body);
        if (res.ok) {
            toast.show('Saved');
            leave();
        }
        return res;
    }

    return (
        <>
            <PageHeader title="Edit employee" subtitle={employee ? employee.fullName : undefined} backTo={detailsPath} />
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
                    {(data) => (
                        // The form reads its values once. A background reload does not overwrite what the user typed.
                        <EmployeeForm
                            key={data.id}
                            initialValues={employeeToForm(data)}
                            save={save}
                            onSubmit={handleSubmit}
                            submitLabel="Save"
                            onCancel={leave}
                        />
                    )}
                </ResourceView>
            </PageContent>
        </>
    );
}
