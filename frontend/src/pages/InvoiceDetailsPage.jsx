import { useLocation, useParams } from 'react-router-dom';
import { getInvoice } from '../api/invoices.js';
import InvoiceActions from '../components/invoices/InvoiceActions.jsx';
import InvoiceAlerts from '../components/invoices/InvoiceAlerts.jsx';
import InvoiceInfoCard from '../components/invoices/InvoiceInfoCard.jsx';
import InvoiceLines from '../components/invoices/InvoiceLines.jsx';
import InvoiceNotes from '../components/invoices/InvoiceNotes.jsx';
import { BillToCard, FromCard } from '../components/invoices/InvoiceParties.jsx';
import InvoiceTotals from '../components/invoices/InvoiceTotals.jsx';
import { invoiceStatusBadge, invoiceTitle } from '../components/invoices/invoiceStatus.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import useResource from '../hooks/useResource.js';
import { formatDateTime } from '../utils/format.js';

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
 * Invoice details (F-35, /invoices/:invoiceId). Replaces the minimal screen F-32 built.
 *
 * One call, GET /invoices/{invoiceId}, returns everything shown; every amount, day count and warning comes from the
 * server and nothing is recalculated on the device.
 *   - Header: the number or "Draft invoice" with the status badge, "client · month", and InvoiceActions (the one
 *     place for the actions of F-36, F-37, F-38 and the P-09 PDF actions; none in F-35).
 *   - Alerts: a draft's Unmarked working days (with "Open attendance"), a cancelled invoice's reason.
 *   - Invoice card: client, billing month, status, number, issue and due dates (once issued), currency.
 *   - Bill to and From: invoice.client and invoice.agency as the API sends them: the current details for a draft,
 *     the copy taken at issue for an issued or cancelled invoice.
 *   - Lines: calculated lines with their calculation (blocks on phones, a table from md), then "Other items".
 *   - Notes and totals (subtotal, tax label and rate with the tax amount, total).
 * F-36 adds "Add item" / manual line taps through InvoiceLines (`manualActions`, `onManualLineClick`) and
 * "Edit notes" through InvoiceNotes (`actions`).
 *
 * States through useResource + ResourceView: skeleton while loading; read offline from the service worker cache
 * (a stable GET URL) with the stale-data notice; never opened and offline: UnavailableOffline; 404: "Invoice not
 * found" with a way back to the list; other errors: an Alert with Retry.
 *
 * Right after F-32 the Invoice returned by POST /invoices arrives in location.state.invoice: it is shown while the
 * GET runs, and kept if the GET cannot answer yet (offline, or the new invoice not found yet).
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
                actions={invoice ? <InvoiceActions invoice={invoice} /> : null}
            />
            <PageContent>
                <ResourceView
                    resource={resource}
                    skeleton={<Skeleton variant="detail" />}
                    notFoundTitle="Invoice not found"
                    notFoundMessage="It may have been deleted. Check the link, or find the invoice in the Invoices list."
                    notFoundAction={
                        <Button variant="secondary" to="/invoices">
                            Back to invoices
                        </Button>
                    }
                    unavailableMessage="Open this invoice once while online to read it offline."
                >
                    {(data) => <InvoiceDetails invoice={data} />}
                </ResourceView>
            </PageContent>
        </>
    );
}

function InvoiceDetails({ invoice }) {
    const calculated = formatDateTime(invoice.calculatedAt, { seconds: false });
    const updated = formatDateTime(invoice.updatedAt, { seconds: false });
    const meta = [calculated && `Calculated ${calculated}`, updated && updated !== calculated && `Updated ${updated}`].filter(Boolean);

    return (
        <>
            <InvoiceAlerts invoice={invoice} />

            <InvoiceInfoCard invoice={invoice} />

            <div className="grid gap-4 md:grid-cols-2">
                <BillToCard invoice={invoice} />
                <FromCard invoice={invoice} />
            </div>

            <InvoiceLines invoice={invoice} />

            <div className="grid items-start gap-4 md:grid-cols-2">
                <InvoiceNotes invoice={invoice} />
                <div className="md:col-start-2">
                    <InvoiceTotals invoice={invoice} />
                </div>
            </div>

            {meta.length > 0 && <p className="text-xs text-ink-muted tabular-nums">{meta.join(' · ')}</p>}
        </>
    );
}
