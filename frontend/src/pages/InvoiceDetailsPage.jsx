import { Pencil, Plus, Settings } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { MANUAL_LINES_MAX, forgetCachedInvoice, getInvoice, refreshInvoiceLists } from '../api/invoices.js';
import { CANCEL_OFFLINE_HINT } from '../components/invoices/cancel.js';
import { EDIT_OFFLINE_HINT, staleWriteMessage } from '../components/invoices/draftEdit.js';
import InvoiceActions from '../components/invoices/InvoiceActions.jsx';
import InvoiceAlerts from '../components/invoices/InvoiceAlerts.jsx';
import { rememberDeletedInvoice } from '../components/invoices/invoiceChanges.js';
import InvoiceInfoCard from '../components/invoices/InvoiceInfoCard.jsx';
import InvoiceLines from '../components/invoices/InvoiceLines.jsx';
import InvoiceNotes from '../components/invoices/InvoiceNotes.jsx';
import { BillToCard, FromCard } from '../components/invoices/InvoiceParties.jsx';
import InvoiceTotals from '../components/invoices/InvoiceTotals.jsx';
import { AGENCY_MISSING_MESSAGE, AGENCY_PROFILE_PATH, ISSUE_EMPTY_HINT, issueBlocker } from '../components/invoices/issue.js';
import { INVOICE_STATUS, invoiceStatusBadge, invoiceTitle } from '../components/invoices/invoiceStatus.js';
import ManualLineSheet from '../components/invoices/ManualLineSheet.jsx';
import NotesSheet from '../components/invoices/NotesSheet.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import useOnlineStatus from '../hooks/useOnlineStatus.js';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';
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
 *
 * F-36 (drafts only, online only): "Recalculate" in InvoiceActions; "Add item" on the "Other items" card and a tap on
 * a manual line open ManualLineSheet (InvoiceLines `manualActions`, `onManualLineClick`); "Edit notes" on the Notes
 * card opens NotesSheet (InvoiceNotes `actions`). Calculated lines are never editable. Issued and cancelled invoices
 * get none of these. Offline, or while the screen shows a cached copy, the buttons are disabled and the screen says
 * "Connect to the internet to edit this draft."; manual lines are then not tappable.
 * After a write the page shows the Invoice the API returned at once (its totals are the server's), toasts, reloads
 * the invoice (a network GET that also refreshes the cached copy) and reloads the month's and the client's invoice
 * lists in the background (refreshInvoiceLists) so their offline copies carry the new totals. The returned copy
 * stays on screen until a load is at least as new (updatedAt).
 * A 409 (no longer a draft: issued or cancelled meanwhile) or 404 (deleted) on a write closes the sheet, shows a
 * danger Alert saying nothing was saved, and reloads the invoice.
 *
 * F-37 (drafts only, online only): "Issue" in InvoiceActions opens IssueDialog. When the draft cannot be issued the
 * button is disabled and the screen says why: "Add at least one line to issue." (no lines), or a warning Alert with
 * "Open agency profile" (/settings/agency) when the agency profile was never saved (invoice.agency has no legal
 * name). After issuing: the returned Invoice is shown at once (number, dates, the copied details, no edit actions),
 * toast "Invoice INV-1042 issued", reload, lists refreshed. 409 INVOICE_NOT_DRAFT / INVOICE_EMPTY and 404 use the
 * same "Not saved" Alert and reload, with wording for issuing.
 *
 * F-38 (online only; offline or on a cached copy the actions are disabled and the screen says "Connect to the
 * internet to …"):
 *   - DRAFT: "More actions" → "Delete draft" (danger confirm). On 204, or 404 (already gone): the draft is dropped
 *     from the lists shown this session (invoiceChanges.js) and from the service worker cache, the lists are
 *     reloaded, toast "Draft deleted", and the page goes back to where the user came from (or the Invoices list
 *     for its month when this was the first page). 409 INVOICE_NOT_DRAFT: "Not saved" Alert and reload.
 *   - ISSUED: "Cancel invoice" (CancelDialog, required reason). The returned Invoice shows at once (Cancelled badge,
 *     the "Cancelled" Alert with the reason, the date and "Generate new draft"), toast, reload, lists refreshed.
 *     404 / 409 INVOICE_NOT_ISSUED: "Not saved" Alert and reload.
 *   - CANCELLED: the "Cancelled" Alert's "Generate new draft" opens the F-32 form for the same client and month.
 * Any 404 on a write also drops the invoice from the lists and the cache, as a delete does.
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
    const navigate = useNavigate();
    const toast = useToast();
    const { online } = useOnlineStatus();
    const loaded = useResource(({ signal }) => getInvoice(invoiceId, { signal }), [invoiceId]);

    // F-36: the Invoice returned by the last write, the open sheet, and the "not saved" notice after a 409 / 404.
    const [written, setWritten] = useState(null);
    const [sheet, setSheet] = useState(null); // null | { type: 'line', line } | { type: 'notes' }
    const [notice, setNotice] = useState(null); // null | { title?, tone?, message, gone }

    const state = location.state && location.state.invoice;
    const fromState = state && state.id === invoiceId ? state : null;
    let resource =
        fromState && loaded.status !== 'loaded'
            ? { ...loaded, status: 'loaded', data: fromState, fromCache: false, fetchedAt: null }
            : loaded;
    if (
        written &&
        written.id === invoiceId &&
        resource.status === 'loaded' &&
        resource.data &&
        (resource.fromCache || String(resource.data.updatedAt || '') < String(written.updatedAt || ''))
    ) {
        resource = { ...resource, data: written, fromCache: false };
    }
    const invoice = resource.status === 'loaded' ? resource.data : null;
    const draft = Boolean(invoice && invoice.status === INVOICE_STATUS.DRAFT);
    const writable = Boolean(invoice) && online && !resource.fromCache;
    const editable = draft && writable;

    function handleChanged(next, message) {
        setSheet(null);
        setNotice(null);
        if (next && next.id === invoiceId) setWritten(next);
        if (message) toast.show(message);
        loaded.reload();
        refreshInvoiceLists(next || invoice || {});
    }

    // Drops a deleted invoice from the lists shown this session and from the service worker cache.
    function forget(gone) {
        rememberDeletedInvoice(gone.id || invoiceId);
        forgetCachedInvoice(gone.id || invoiceId);
    }

    // F-38: the draft is gone (204, or 404 on DELETE). Leave the page: back to where the user came from, or to the
    // month's Invoices list when this page was opened first.
    function handleDeleted(gone) {
        const deleted = gone || invoice || {};
        forget(deleted);
        refreshInvoiceLists(deleted);
        toast.show('Draft deleted');
        if (window.history.state && window.history.state.idx > 0) navigate(-1);
        else navigate(deleted.billingMonth ? `/invoices?month=${deleted.billingMonth}` : '/invoices', { replace: true });
    }

    function handleStale(error, override) {
        setSheet(null);
        setWritten(null);
        if (error && error.status === 404) forget(invoice || {});
        setNotice(override || { message: staleWriteMessage(error), gone: Boolean(error && error.status === 404) });
        loaded.reload();
        refreshInvoiceLists(invoice || {});
    }

    return (
        <>
            <PageHeader
                title={invoice ? <Title invoice={invoice} /> : 'Invoice'}
                subtitle={invoice ? [invoice.clientName, invoice.billingMonth].filter(Boolean).join(' · ') : undefined}
                backTo="/invoices"
                actions={
                    invoice ? (
                        <InvoiceActions
                            invoice={invoice}
                            editable={editable}
                            writable={writable}
                            onChanged={handleChanged}
                            onDeleted={handleDeleted}
                            onStale={handleStale}
                        />
                    ) : null
                }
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
                    {(data) => (
                        <InvoiceDetails
                            invoice={data}
                            editable={editable}
                            writable={writable}
                            notice={notice}
                            onDismissNotice={() => setNotice(null)}
                            onAddLine={() => setSheet({ type: 'line', line: null })}
                            onEditLine={(line) => setSheet({ type: 'line', line })}
                            onEditNotes={() => setSheet({ type: 'notes' })}
                        />
                    )}
                </ResourceView>
            </PageContent>
            {draft && sheet && sheet.type === 'line' && (
                <ManualLineSheet
                    invoice={invoice}
                    line={sheet.line}
                    onSaved={handleChanged}
                    onStale={handleStale}
                    onClose={() => setSheet(null)}
                />
            )}
            {draft && sheet && sheet.type === 'notes' && (
                <NotesSheet invoice={invoice} onSaved={handleChanged} onStale={handleStale} onClose={() => setSheet(null)} />
            )}
        </>
    );
}

function InvoiceDetails({ invoice, editable, writable, notice, onDismissNotice, onAddLine, onEditLine, onEditNotes }) {
    const draft = invoice.status === INVOICE_STATUS.DRAFT;
    const issued = invoice.status === INVOICE_STATUS.ISSUED;
    const manualCount = Array.isArray(invoice.manualLines) ? invoice.manualLines.length : 0;
    const atMax = manualCount >= MANUAL_LINES_MAX;
    const blocker = issueBlocker(invoice);
    const calculated = formatDateTime(invoice.calculatedAt, { seconds: false });
    const updated = formatDateTime(invoice.updatedAt, { seconds: false });
    const meta = [calculated && `Calculated ${calculated}`, updated && updated !== calculated && `Updated ${updated}`].filter(Boolean);

    return (
        <>
            {notice && (
                <Alert
                    tone={notice.tone || 'danger'}
                    title={notice.title || 'Not saved'}
                    action={
                        notice.gone ? (
                            <Button size="sm" variant="secondary" to="/invoices">
                                Back to invoices
                            </Button>
                        ) : (
                            <Button size="sm" variant="ghost" onClick={onDismissNotice}>
                                Dismiss
                            </Button>
                        )
                    }
                >
                    {notice.message}
                </Alert>
            )}

            {draft && !editable && <p className="text-sm text-ink-muted">{EDIT_OFFLINE_HINT}</p>}
            {issued && !writable && <p className="text-sm text-ink-muted">{CANCEL_OFFLINE_HINT}</p>}

            {blocker === 'empty' && <p className="text-sm text-ink-muted">{ISSUE_EMPTY_HINT}</p>}
            {blocker === 'agency' && (
                <Alert
                    tone="warning"
                    title="Agency profile needed to issue"
                    action={
                        <Button size="sm" variant="secondary" icon={Settings} to={AGENCY_PROFILE_PATH}>
                            Open agency profile
                        </Button>
                    }
                >
                    {AGENCY_MISSING_MESSAGE}
                </Alert>
            )}

            <InvoiceAlerts invoice={invoice} />

            <InvoiceInfoCard invoice={invoice} />

            <div className="grid gap-4 md:grid-cols-2">
                <BillToCard invoice={invoice} />
                <FromCard invoice={invoice} />
            </div>

            <InvoiceLines
                invoice={invoice}
                manualActions={
                    draft ? (
                        <Button size="sm" variant="ghost" icon={Plus} onClick={onAddLine} disabled={!editable || atMax}>
                            Add item
                        </Button>
                    ) : undefined
                }
                onManualLineClick={draft && editable ? onEditLine : undefined}
            />
            {draft && atMax && (
                <p className="-mt-2 text-sm text-ink-muted">
                    An invoice can have up to {MANUAL_LINES_MAX} other items. Remove one to add another.
                </p>
            )}

            <div className="grid items-start gap-4 md:grid-cols-2">
                <InvoiceNotes
                    invoice={invoice}
                    actions={
                        draft ? (
                            <Button size="sm" variant="ghost" icon={Pencil} onClick={onEditNotes} disabled={!editable}>
                                Edit notes
                            </Button>
                        ) : undefined
                    }
                />
                <div className="md:col-start-2">
                    <InvoiceTotals invoice={invoice} />
                </div>
            </div>

            {meta.length > 0 && <p className="text-xs text-ink-muted tabular-nums">{meta.join(' · ')}</p>}
        </>
    );
}
