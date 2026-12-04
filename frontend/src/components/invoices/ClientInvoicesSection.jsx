import { Plus, Receipt } from 'lucide-react';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';

/**
 * Invoices section on client details, registered in CLIENT_DETAIL_SECTIONS (src/sections.js, P-08).
 * Built with F-32 as the "New invoice" entry point only (to /invoices/new?clientId=<id>); F-34 adds the client's
 * invoice list. The API also generates drafts for archived clients, so the action is not disabled for them.
 */
export default function ClientInvoicesSection({ client }) {
    const clientId = client && client.id;
    return (
        <Card
            title="Invoices"
            actions={
                <Button
                    size="sm"
                    variant="secondary"
                    icon={Plus}
                    to={clientId ? `/invoices/new?clientId=${encodeURIComponent(clientId)}` : undefined}
                    disabled={!clientId}
                >
                    New invoice
                </Button>
            }
            padded={false}
        >
            <div className="flex items-center gap-3 px-4 py-4 text-sm text-ink-muted">
                <Receipt aria-hidden="true" className="h-5 w-5 shrink-0" />
                <p>Generate a draft invoice for this client and a month.</p>
            </div>
        </Card>
    );
}
