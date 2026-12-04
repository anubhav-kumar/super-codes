import { useLocation, useParams } from 'react-router-dom';
import { getInvoice } from '../api/invoices.js';
import InvoiceAlerts from '../components/invoices/InvoiceAlerts.jsx';
import InvoiceLines from '../components/invoices/InvoiceLines.jsx';
import InvoiceTotals from '../components/invoices/InvoiceTotals.jsx';
import { invoiceStatusBadge, invoiceTitle } from '../components/invoices/invoiceStatus.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import useResource from '../hooks/useResource.js';

function Title({ invoice }) {
    const badge = invoiceStatusBadge(invoice);
    return (
        <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{invoiceTitle(invoice)}</span>
            <StatusBadge label={badge.label} tone={badge.tone} />
        </span>
    );
}

/**
 * Invoice details (/invoices/:invoiceId). Minimal version built with F-32 so a generated draft can be opened;
 * F-35 replaces and extends it (dates, bill to, actions in one place for F-36 to F-38 and the P-09 PDF actions).
 *
 * One call, GET /invoices/{invoiceId}. Shows the header (number or "Draft invoice", status badge, client and
 * month), the alerts (Unmarked working days on a draft, the reason on a cancelled invoice), the lines, the totals
 * and the notes. Every amount comes from the server.
 *
 * Right after F-32 the Invoice returned by POST /invoices arrives in location.state.invoice: it is shown while
 * the GET runs, and kept if the GET cannot answer yet (offline, or the new invoice not found yet).
 * Read offline from the service worker cache, with the stale-data notice; never opened: UnavailableOffline.
 */
export default function InvoiceDetailsPage() {
    const { invoiceId } = useParams();
    const location = useLocation();
    const loaded = useResource(({ signal }) => getInvoice(invoiceId, { signal }), [invoiceId]);

    const state = location.state && location.state.invoice;
    const fromState = state && state.id === invoiceId ? state : null;
    const resource =
        fromState && loaded.status !== 'loaded'
            ? { ...loaded, status: 'loaded', data: fromState, fromCache: false, fetchedAt: null }
            : loaded;
    const invoice = resource.status === 'loaded' ? resource.data : null;

    return (
        <>
            <PageHeader
                title={invoice ? <Title invoice={invoice} /> : 'Invoice'}
                subtitle={invoice ? [invoice.clientName, invoice.billingMonth].filter(Boolean).join(' · ') : undefined}
                backTo="/invoices"
            />
            <PageContent>
                <ResourceView
                    resource={resource}
                    skeleton={<Skeleton variant="detail" />}
                    notFoundTitle="Invoice not found"
                    notFoundMessage="Check the link, or find the invoice in the Invoices list."
                    notFoundAction={
                        <Button variant="secondary" to="/invoices">
                            Back to invoices
                        </Button>
                    }
                >
                    {(data) => (
                        <>
                            <InvoiceAlerts invoice={data} />
                            <InvoiceLines invoice={data} />
                            <InvoiceTotals invoice={data} />
                            {data.notes && (
                                <Card title="Notes">
                                    <p className="text-sm whitespace-pre-line text-ink">{data.notes}</p>
                                </Card>
                            )}
                        </>
                    )}
                </ResourceView>
            </PageContent>
        </>
    );
}
