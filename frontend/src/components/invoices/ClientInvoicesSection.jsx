import { Plus, Receipt } from 'lucide-react';
import { useMemo } from 'react';
import { listClientInvoices } from '../../api/invoices.js';
import useResource from '../../hooks/useResource.js';
import StaleDataNotice from '../offline/StaleDataNotice.jsx';
import UnavailableOffline from '../state/UnavailableOffline.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import { withInvoiceChanges } from './invoiceChanges.js';
import InvoiceListItem from './InvoiceListItem.jsx';
import { sortedClientInvoices } from './invoiceList.js';

/**
 * Invoices section on client details (F-34), registered in CLIENT_DETAIL_SECTIONS (src/sections.js, P-08).
 * Gets `{ client }` from the page. Loads the client's invoices (every status and month, GET /invoices?clientId=),
 * newest month first: number or "Draft", month, total with currency and a status badge, each linking to
 * /invoices/:invoiceId. "New invoice" opens /invoices/new?clientId=<id>; the API also generates drafts for archived
 * clients, so it is not disabled for them. Handles its own loading, stale (cached), unavailable-offline and error
 * states inside the card.
 */
export default function ClientInvoicesSection({ client }) {
    const clientId = client && client.id;
    const resource = useResource(({ signal }) => listClientInvoices(clientId, { signal }), [clientId], {
        enabled: Boolean(clientId),
    });
    // F-38: drafts deleted and invoices cancelled on this device show as such even before the list index catches up.
    const invoices = useMemo(() => sortedClientInvoices(withInvoiceChanges(resource.data)), [resource.data]);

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
            <SectionBody resource={resource} invoices={invoices} />
        </Card>
    );
}

function SectionBody({ resource, invoices }) {
    const { status, fromCache, fetchedAt, error, reload } = resource;

    if (status === 'loading') {
        return (
            <div className="p-4">
                <Skeleton lines={3} />
            </div>
        );
    }
    if (status === 'unavailable') {
        return (
            <div className="p-4">
                <UnavailableOffline
                    onRetry={reload}
                    message="Open this client once while online to read its invoices offline."
                />
            </div>
        );
    }
    if (status === 'error' || status === 'not-found') {
        return (
            <div className="p-4">
                <Alert
                    tone="danger"
                    title="Could not load invoices"
                    action={
                        <Button size="sm" variant="secondary" onClick={reload}>
                            Retry
                        </Button>
                    }
                >
                    {error ? error.message : 'Something went wrong.'}
                </Alert>
            </div>
        );
    }

    return (
        <>
            {fromCache && (
                <div className="px-4 pt-4">
                    <StaleDataNotice fetchedAt={fetchedAt} />
                </div>
            )}
            {invoices.length === 0 ? (
                <div className="flex items-center gap-3 px-4 py-4 text-sm text-ink-muted">
                    <Receipt aria-hidden="true" className="h-5 w-5 shrink-0" />
                    <p>No invoices yet</p>
                </div>
            ) : (
                <ul className="divide-y divide-line">
                    {invoices.map((inv) => (
                        <InvoiceListItem key={inv.id} invoice={inv} showClient={false} />
                    ))}
                </ul>
            )}
        </>
    );
}
