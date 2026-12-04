import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { createEmployee } from '../api/employees.js';
import EmployeeForm, { EMPTY_EMPLOYEE_FORM } from '../components/employees/EmployeeForm.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import useMutation from '../hooks/useMutation.js';
import useToast from '../hooks/useToast.js';

/**
 * Add an employee (F-08, /employees/new). Online only.
 * The new employee is Active (set by the server). After saving, their details screen opens.
 */
export default function EmployeeNewPage() {
    const navigate = useNavigate();
    const toast = useToast();
    // One id per visit, so a retry after a lost response returns the employee already created (200).
    const idRef = useRef(null);
    if (!idRef.current) idRef.current = crypto.randomUUID();

    const create = useMutation(createEmployee);

    async function handleSubmit(body) {
        const res = await create.run({ id: idRef.current, ...body });
        if (res.ok) {
            toast.show('Employee added');
            const id = (res.data && res.data.id) || idRef.current;
            navigate(`/employees/${encodeURIComponent(id)}`, { replace: true });
        }
        return res;
    }

    return (
        <>
            <PageHeader title="Add employee" backTo="/employees" />
            <PageContent narrow>
                <EmployeeForm
                    initialValues={EMPTY_EMPLOYEE_FORM}
                    save={create}
                    onSubmit={handleSubmit}
                    submitLabel="Add employee"
                    cancelTo="/employees"
                />
            </PageContent>
        </>
    );
}
