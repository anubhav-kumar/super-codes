import { SearchX, UserPlus, Users } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listEmployees } from '../api/employees.js';
import SearchField from '../components/form/SearchField.jsx';
import SegmentedControl from '../components/form/SegmentedControl.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ListItem from '../components/ui/ListItem.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import useResource from '../hooks/useResource.js';
import { countryName } from '../utils/countries.js';

/** ?status= values. Active is the default and is left out of the URL. */
const FILTERS = [
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'all', label: 'All' },
];
const FILTER_STATUS = { active: 'ACTIVE', inactive: 'INACTIVE' };

/** Same order as the server: full name case-insensitively, then id. */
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

const plural = (n) => `${n} ${n === 1 ? 'employee' : 'employees'}`;

/**
 * Employees (F-09, /employees). Read offline.
 * Loads every employee once (all statuses) and filters by status (?status=) and search (?q=) on the device,
 * so every filter works offline from one cached response and Back restores the filter and search.
 */
export default function EmployeesPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const filter = FILTERS.some((f) => f.value === searchParams.get('status')) ? searchParams.get('status') : 'active';
    const query = searchParams.get('q') || '';
    const term = query.trim().toLowerCase();

    const resource = useResource(({ signal }) => listEmployees({ signal }), []);

    const all = useMemo(() => {
        const items = (resource.data && resource.data.items) || [];
        return [...items].sort(byName);
    }, [resource.data]);

    const inFilter = useMemo(
        () => (filter === 'all' ? all : all.filter((e) => e.status === FILTER_STATUS[filter])),
        [all, filter]
    );
    const shown = useMemo(() => inFilter.filter((e) => matches(e, term)), [inFilter, term]);

    // Filter and search live in the URL (replace, so typing does not add history entries).
    const setParam = (name, value, fallback = '') => {
        setSearchParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                if (value && value !== fallback) next.set(name, value);
                else next.delete(name);
                return next;
            },
            { replace: true }
        );
    };
    const setFilter = (value) => setParam('status', value, 'active');
    const setQuery = (value) => setParam('q', value);

    const addButton = (
        <Button icon={UserPlus} to="/employees/new">
            Add employee
        </Button>
    );

    return (
        <>
            <PageHeader
                title="Employees"
                actions={
                    <Button icon={UserPlus} to="/employees/new" aria-label="Add employee">
                        <span className="hidden sm:inline">Add employee</span>
                    </Button>
                }
            />
            <PageContent>
                <ResourceView resource={resource}>
                    {() =>
                        all.length === 0 ? (
                            <EmptyState
                                icon={Users}
                                title="No employees yet"
                                message="Add your first employee to place them with clients."
                                action={addButton}
                            />
                        ) : (
                            <div className="space-y-4">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                                    <SearchField
                                        value={query}
                                        onChange={setQuery}
                                        placeholder="Search by name or code"
                                        className="sm:flex-1"
                                    />
                                    <SegmentedControl
                                        label="Employee status"
                                        options={FILTERS}
                                        value={filter}
                                        onChange={setFilter}
                                        className="w-full sm:w-auto"
                                    />
                                </div>

                                {shown.length === 0 ? (
                                    term ? (
                                        <EmptyState
                                            icon={SearchX}
                                            title={`No employees match "${query.trim()}".`}
                                            action={
                                                <Button variant="secondary" onClick={() => setQuery('')}>
                                                    Clear search
                                                </Button>
                                            }
                                        />
                                    ) : (
                                        <EmptyState
                                            icon={Users}
                                            title={filter === 'inactive' ? 'No inactive employees' : 'No active employees'}
                                            message={
                                                filter === 'inactive'
                                                    ? 'Employees you deactivate are listed here.'
                                                    : 'Every employee is inactive. Reactivate one from the Inactive list, or add a new one.'
                                            }
                                            action={filter === 'inactive' ? null : addButton}
                                        />
                                    )
                                ) : (
                                    <>
                                        <p className="text-sm text-ink-muted tabular-nums" aria-live="polite">
                                            {plural(shown.length)}
                                        </p>
                                        <Card padded={false}>
                                            <ul className="divide-y divide-line">
                                                {shown.map((e) => {
                                                    const inactive = e.status === 'INACTIVE';
                                                    return (
                                                        <ListItem
                                                            key={e.id}
                                                            to={`/employees/${encodeURIComponent(e.id)}`}
                                                            title={e.fullName}
                                                            subtitle={[e.employeeCode, e.jobTitle].filter(Boolean).join(' · ')}
                                                            meta={countryName(e.countryOfWork)}
                                                            muted={inactive}
                                                            trailing={inactive ? <StatusBadge label="Inactive" /> : null}
                                                        />
                                                    );
                                                })}
                                            </ul>
                                        </Card>
                                    </>
                                )}
                            </div>
                        )
                    }
                </ResourceView>
            </PageContent>
        </>
    );
}
