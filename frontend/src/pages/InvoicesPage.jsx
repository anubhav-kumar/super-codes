import { Plus, Receipt } from 'lucide-react';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { currentMonth } from '../utils/format.js';

/**
 * Invoices (/invoices). Placeholder built with F-32: only the "New invoice" entry point (to /invoices/new?month=).
 * F-34 replaces it with the month list, filters and totals, and F-33 adds "Generate drafts".
 */
export default function InvoicesPage() {
    const newPath = `/invoices/new?month=${currentMonth()}`;
    return (
        <>
            <PageHeader
                title="Invoices"
                actions={
                    <Button size="sm" icon={Plus} to={newPath}>
                        New invoice
                    </Button>
                }
            />
            <PageContent>
                <EmptyState
                    icon={Receipt}
                    title="Create an invoice"
                    message="Pick a client and a month to generate a draft invoice from attendance."
                    action={<Button to={newPath}>New invoice</Button>}
                />
            </PageContent>
        </>
    );
}
