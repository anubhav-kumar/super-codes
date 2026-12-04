import { Plus } from 'lucide-react';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import { formatDate } from '../../utils/format.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ListItem from '../ui/ListItem.jsx';
import Money from '../ui/Money.jsx';
import { savedSalariesFor } from './savedSalaries.js';

/** Path of the Add salary screen (F-18). */
export const salaryNewPath = (employeeId) => `/employees/${encodeURIComponent(employeeId)}/salaries/new`;

/** "Add salary" (online only). `defaultCurrency` preselects the currency on the add screen. */
export function AddSalaryButton({ employeeId, defaultCurrency }) {
    const { online } = useOnlineStatus();
    if (!online) {
        return (
            <Button size="sm" variant="secondary" icon={Plus} disabled>
                Add salary
            </Button>
        );
    }
    return (
        <Button
            size="sm"
            variant="secondary"
            icon={Plus}
            to={salaryNewPath(employeeId)}
            state={{ fromDetails: true, defaultCurrency: defaultCurrency || undefined }}
        >
            Add salary
        </Button>
    );
}

/** One salary entry row: "SGD 6,500.00 / month", "From 2026-04-01", the note. */
export function SalaryRow({ salary, trailing, to }) {
    return (
        <ListItem
            title={
                <>
                    <Money amount={salary.amount} currency={salary.currency} /> <span className="text-ink-muted">/ month</span>
                </>
            }
            subtitle={<span className="tabular-nums">From {formatDate(salary.effectiveFrom)}</span>}
            meta={salary.note || undefined}
            trailing={trailing}
            to={to}
        />
    );
}

/**
 * Salary section on employee details (registered in src/sections.js under P-05; gets { employee }).
 * F-18: the "Add salary" action, and the entries saved on this device in this session, so a saved entry
 * shows on the details screen. F-19 replaces the body with the current salary and the full history
 * (GET /salaries?employeeId=) and its four states; F-20 links rows to the edit screen.
 */
export default function EmployeeSalarySection({ employee }) {
    const { online } = useOnlineStatus();
    const saved = savedSalariesFor(employee.id);

    return (
        <Card
            title="Salary"
            padded={saved.length === 0}
            actions={<AddSalaryButton employeeId={employee.id} defaultCurrency={saved[0] && saved[0].currency} />}
        >
            {saved.length === 0 ? (
                <p className="text-sm text-ink-muted">Record the monthly gross salary and each revision with the date it starts.</p>
            ) : (
                <ul className="divide-y divide-line" aria-label="Salary entries added">
                    {saved.map((salary) => (
                        <SalaryRow key={salary.id} salary={salary} trailing={<span className="text-xs text-ink-muted">Added</span>} />
                    ))}
                </ul>
            )}
            {!online && (
                <p className={`text-xs text-ink-muted ${saved.length === 0 ? 'mt-2' : 'px-4 pb-3'}`}>
                    Connect to the internet to add a salary.
                </p>
            )}
        </Card>
    );
}
