import { FilePlus2, Plus, Receipt } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { generateDrafts, listInvoices } from '../api/invoices.js';
import ClientSelect from '../components/clients/ClientSelect.jsx';
import MonthPicker from '../components/form/MonthPicker.jsx';
import SegmentedControl from '../components/form/SegmentedControl.jsx';
import GenerateDraftsResult from '../components/invoices/GenerateDraftsResult.jsx';
import { withInvoiceChanges, withResultChanges } from '../components/invoices/invoiceChanges.js';
import InvoiceListItem from '../components/invoices/InvoiceListItem.jsx';
import { sortedMonthInvoices, totalsByCurrency } from '../components/invoices/invoiceList.js';
import { INVOICE_STATUS } from '../components/invoices/invoiceStatus.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Money from '../components/ui/Money.jsx';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import useOnlineStatus from '../hooks/useOnlineStatus.js';
import { currentMonth } from '../utils/format.js';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const OFFLINE_HINT = 'Connect to the internet to generate drafts.';
const RETRY_HINT = 'Running it again does not create duplicates.';

const FILTERS = [
    { value: 'all', label: 'All' },
    { value: 'draft', label: 'Draft' },
    { value: 'issued', label: 'Issued' },
    { value: 'cancelled', label: 'Cancelled' },
];
const FILTER_STATUS = {
    all: null,
    draft: INVOICE_STATUS.DRAFT,
    issued: INVOICE_STATUS.ISSUED,
    cancelled: INVOICE_STATUS.CANCELLED,
};

/**
 * Invoices (/invoices, `?month=&clientId=&status=`).
 *
 * List (F-34, read offline): loads the chosen month's invoices once (GET /invoices?month=&status=ALL, every client and
 * status) and filters on the device by client (`?clientId=`, ClientSelect with "All clients") and status
 * (`?status=` draft / issued / cancelled; All by default and left out of the URL). Rows show the number or "Draft",
 * the client, the month, the total with its currency and a status badge, and open /invoices/:invoiceId.
 * A totals card shows the month's total per currency, excluding Cancelled invoices; it follows the client filter but
 * not the status filter. Each month opened online is readable offline from the service worker cache (stale notice).
 *
 * "Generate drafts" (F-33, online only): a MonthPicker (default the current month, kept in `?month=`) and
 * "Generate drafts for 2026-12", which asks for confirmation and then calls POST /invoices/generate-month.
 * The response opens GenerateDraftsResult (created / skipped existing / skipped no placements / not generated,
 * Unmarked-day warnings, links to each invoice; "Run again" when some clients were not generated). The result is kept in this history entry's state, so Back from an opened invoice shows it
 * again; closing the sheet clears it. After a timeout or 500 the user can simply confirm again: the server creates no
 * duplicates for a month.
 */
export default function InvoicesPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const [params, setSearchParams] = useSearchParams();
    const { online } = useOnlineStatus();

    const paramMonth = params.get('month');
    const month = paramMonth && MONTH_RE.test(paramMonth) ? paramMonth : currentMonth();
    const newPath = `/invoices/new?month=${month}`;
    const filter = FILTERS.some((f) => f.value === params.get('status')) ? params.get('status') : 'all';
    const clientId = params.get('clientId') || '';

    const resource = useResource(({ signal }) => listInvoices({ month, signal }), [month]);
    // F-38: drafts deleted and invoices cancelled on this device show as such even before the list index catches up.
    const invoices = useMemo(() => sortedMonthInvoices(withInvoiceChanges(resource.data)), [resource.data]);

    const [confirming, setConfirming] = useState(false);
    const generate = useMutation((billingMonth) => generateDrafts(billingMonth));
    const result = withResultChanges((location.state && location.state.generateDraftsResult) || null);

    function keepState(state) {
        navigate({ pathname: location.pathname, search: location.search }, { replace: true, state });
    }

    function setParam(key, value, fallback = '') {
        setSearchParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                if (value && value !== fallback) next.set(key, value);
                else next.delete(key);
                return next;
            },
            { replace: true }
        );
    }
    const handleMonthChange = (value) => setParam('month', value);
    const setFilter = (value) => setParam('status', value, 'all');
    const setClient = (value) => setParam('clientId', value);
    const clearFilters = () =>
        setSearchParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                next.delete('status');
                next.delete('clientId');
                return next;
            },
            { replace: true }
        );

    function openConfirm() {
        generate.reset();
        setConfirming(true);
    }

    async function handleConfirm() {
        const res = await generate.run(month);
        if (!res.ok) return;
        setConfirming(false);
        keepState({ generateDraftsResult: { billingMonth: month, ...(res.data || {}) } });
    }

    // F-33 follow-up: "Run again" in the result sheet when some clients were not generated (`failed`). Runs the same
    // month as the shown result and replaces it with the new response; clients already done come back as skipped.
    async function handleRunAgain() {
        const billingMonth = result && result.billingMonth;
        if (!billingMonth) return;
        const res = await generate.run(billingMonth);
        if (!res.ok) return;
        keepState({ generateDraftsResult: { billingMonth, ...(res.data || {}) } });
    }

    function handleResultClose() {
        keepState(null);
        resource.reload();
    }

    const forClient = clientId ? invoices.filter((inv) => inv.clientId === clientId) : invoices;
    const status = FILTER_STATUS[filter];
    const shown = status ? forClient.filter((inv) => inv.status === status) : forClient;

    const err = generate.error;
    let confirmError = null;
    if (err) confirmError = err.offline || err.code === 'VALIDATION_FAILED' ? err.message : `${err.message} ${RETRY_HINT}`;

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
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <MonthPicker value={month} onChange={handleMonthChange} label="Billing month" />
                    <div className="sm:text-right">
                        <Button variant="secondary" icon={FilePlus2} onClick={openConfirm} disabled={!online}>
                            Generate drafts for {month}
                        </Button>
                        {!online && <p className="mt-1 text-sm text-ink-muted">{OFFLINE_HINT}</p>}
                    </div>
                </div>

                <ResourceView
                    resource={resource}
                    unavailableMessage="Open this month once while online to read its invoices offline."
                >
                    {() => {
                        if (invoices.length === 0) {
                            return (
                                <EmptyState
                                    icon={Receipt}
                                    title={`No invoices for ${month}`}
                                    action={
                                        <Button icon={FilePlus2} onClick={openConfirm} disabled={!online}>
                                            Generate drafts for {month}
                                        </Button>
                                    }
                                />
                            );
                        }
                        return (
                            <>
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                                    <div className="sm:flex-1">
                                        <ClientSelect
                                            status="all"
                                            allowAll
                                            label="Client"
                                            labelHidden
                                            value={clientId}
                                            onChange={(value) => setClient(value)}
                                        />
                                    </div>
                                    <SegmentedControl
                                        label="Invoice status"
                                        options={FILTERS}
                                        value={filter}
                                        onChange={setFilter}
                                        className="w-full sm:w-auto"
                                    />
                                </div>

                                {forClient.length > 0 && <MonthTotals month={month} invoices={forClient} />}

                                {shown.length > 0 ? (
                                    <>
                                        <p className="text-sm text-ink-muted" aria-live="polite">
                                            {shown.length === 1 ? '1 invoice' : `${shown.length} invoices`}
                                        </p>
                                        <Card padded={false}>
                                            <ul className="divide-y divide-line">
                                                {shown.map((inv) => (
                                                    <InvoiceListItem key={inv.id} invoice={inv} />
                                                ))}
                                            </ul>
                                        </Card>
                                    </>
                                ) : (
                                    <EmptyState
                                        icon={Receipt}
                                        title="No matching invoices"
                                        message={`No invoices for ${month} match these filters.`}
                                        action={
                                            <Button variant="secondary" onClick={clearFilters}>
                                                Show all invoices
                                            </Button>
                                        }
                                    />
                                )}
                            </>
                        );
                    }}
                </ResourceView>
            </PageContent>

            <ConfirmDialog
                open={confirming}
                title="Generate drafts"
                message={`Generate drafts for ${month}? Every Active client with placements this month gets a draft, unless it already has an invoice.`}
                confirmLabel="Generate drafts"
                busy={generate.running}
                error={confirmError}
                confirmDisabled={!online}
                onConfirm={handleConfirm}
                onCancel={() => setConfirming(false)}
            >
                {!online && <p className="text-sm text-ink-muted">{OFFLINE_HINT}</p>}
            </ConfirmDialog>

            <GenerateDraftsResult
                result={result}
                onClose={handleResultClose}
                onRunAgain={handleRunAgain}
                running={generate.running}
                runAgainDisabled={!online}
                runAgainHint={!online ? OFFLINE_HINT : null}
                runAgainError={confirming ? null : confirmError}
            />
        </>
    );
}

/** "Total for 2026-12 (excluding cancelled)": one line per currency, from the rows of the chosen client (or all). */
function MonthTotals({ month, invoices }) {
    const totals = totalsByCurrency(invoices);
    return (
        <Card title={`Total for ${month} (excluding cancelled)`}>
            {totals.length === 0 ? (
                <p className="text-sm text-ink-muted">Nothing billed: every invoice here is cancelled.</p>
            ) : (
                <ul className="flex flex-col gap-1">
                    {totals.map((t) => (
                        <li key={t.currency} className="text-base font-semibold text-ink">
                            <Money amount={t.total} currency={t.currency} />
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}
