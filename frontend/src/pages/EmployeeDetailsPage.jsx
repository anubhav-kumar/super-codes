import { Pencil } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { getEmployee } from '../api/employees.js';
import DetailSections from '../components/layout/DetailSections.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import DetailList from '../components/ui/DetailList.jsx';
import MaskedValue from '../components/ui/MaskedValue.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import useResource from '../hooks/useResource.js';
import { EMPLOYEE_DETAIL_SECTIONS } from '../sections.js';
import { countryName } from '../utils/countries.js';
import { formatDate, formatDateTime } from '../utils/format.js';

const LINK = 'text-primary-600 underline-offset-2 hover:text-primary-700 hover:underline';

function StatusPill({ status }) {
    return status === 'INACTIVE' ? <StatusBadge label="Inactive" /> : <StatusBadge label="Active" tone="success" />;
}

/** Header title: the name, with the status badge next to it. */
function Title({ employee }) {
    return (
        <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{employee.fullName}</span>
            <StatusPill status={employee.status} />
        </span>
    );
}

function EmployeeCards({ employee }) {
    const bank = employee.bank || {};
    const added = formatDateTime(employee.createdAt, { seconds: false });
    const updated = formatDateTime(employee.updatedAt, { seconds: false });

    return (
        <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
                <Card title="Personal">
                    <DetailList
                        items={[
                            { label: 'Full name', value: employee.fullName },
                            { label: 'Employee code', value: employee.employeeCode },
                            { label: 'Nationality', value: countryName(employee.nationality) },
                            {
                                label: 'Email',
                                value: employee.email && (
                                    <a href={`mailto:${employee.email}`} className={LINK}>
                                        {employee.email}
                                    </a>
                                ),
                            },
                            {
                                label: 'Phone',
                                value: employee.phone && (
                                    <a href={`tel:${employee.phone.replace(/[^\d+]/g, '') || employee.phone}`} className={`${LINK} tabular-nums`}>
                                        {employee.phone}
                                    </a>
                                ),
                            },
                        ]}
                    />
                </Card>

                <Card title="Job">
                    <DetailList
                        items={[
                            { label: 'Job title', value: employee.jobTitle },
                            { label: 'Country of work', value: countryName(employee.countryOfWork) },
                            {
                                label: 'Join date',
                                value: employee.joinDate && <span className="tabular-nums">{formatDate(employee.joinDate)}</span>,
                            },
                            { label: 'Status', value: <StatusPill status={employee.status} /> },
                        ]}
                    />
                </Card>

                <Card title="Bank details for salary">
                    <DetailList
                        items={[
                            { label: 'Bank name', value: bank.bankName },
                            { label: 'Account name', value: bank.accountName },
                            {
                                label: 'Account number or IBAN',
                                value: bank.accountNumber && <MaskedValue value={bank.accountNumber} />,
                            },
                        ]}
                    />
                </Card>

                <Card title="Notes">
                    {employee.notes ? (
                        <p className="text-sm break-words whitespace-pre-line text-ink">{employee.notes}</p>
                    ) : (
                        <p className="text-sm text-ink-muted">No notes.</p>
                    )}
                </Card>
            </div>

            {(added || updated) && (
                <p className="text-xs text-ink-muted tabular-nums">
                    {[added && `Added ${added}`, updated && `Last updated ${updated}`].filter(Boolean).join(' · ')}
                </p>
            )}
        </div>
    );
}

/**
 * Employee details (F-10, /employees/:employeeId). Read offline: an employee opened before is served
 * from the service worker cache with StaleDataNotice. The bank account number stays masked
 * (last 4 characters) until "Show" is tapped. Contact and bank details are shown only here and never logged.
 * Below its own cards the page renders the sections that later pipelines register in EMPLOYEE_DETAIL_SECTIONS
 * (P-05 salary, P-06 placements); each gets { employee } and handles its own states.
 */
export default function EmployeeDetailsPage() {
    const { employeeId } = useParams();
    const resource = useResource(({ signal }) => getEmployee(employeeId, { signal }), [employeeId]);
    const employee = resource.status === 'loaded' ? resource.data : null;

    return (
        <>
            <PageHeader
                title={employee ? <Title employee={employee} /> : 'Employee'}
                subtitle={employee ? employee.employeeCode : undefined}
                backTo="/employees"
                actions={
                    employee && (
                        <Button
                            variant="secondary"
                            icon={Pencil}
                            to={`/employees/${encodeURIComponent(employee.id)}/edit`}
                            state={{ fromDetails: true }}
                            aria-label="Edit"
                        >
                            <span className="hidden sm:inline">Edit</span>
                        </Button>
                    )
                }
            />
            <PageContent>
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
                        <div className="space-y-4">
                            <EmployeeCards employee={data} />
                            <DetailSections sections={EMPLOYEE_DETAIL_SECTIONS} props={{ employee: data }} />
                        </div>
                    )}
                </ResourceView>
            </PageContent>
        </>
    );
}
