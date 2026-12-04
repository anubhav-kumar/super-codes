import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createDraft } from '../api/invoices.js';
import ClientSelect from '../components/clients/ClientSelect.jsx';
import FormActions from '../components/form/FormActions.jsx';
import FormError from '../components/form/FormError.jsx';
import MonthPicker from '../components/form/MonthPicker.jsx';
import { invoicePath } from '../components/invoices/invoiceStatus.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import Alert from '../components/ui/Alert.jsx';
import Card from '../components/ui/Card.jsx';
import useMutation from '../hooks/useMutation.js';
import useToast from '../hooks/useToast.js';
import { currentMonth } from '../utils/format.js';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * New invoice (F-32, /invoices/new, `?clientId=&month=` preset the form). Online only.
 *
 * The user picks an Active client (ClientSelect) and a billing month (MonthPicker, default the current month), then
 * "Generate draft" calls POST /invoices with a device-generated id:
 *   - 201: the new draft opens, toast "Draft created".
 *   - 200: a non-cancelled invoice already exists for the client and month; it opens (the returned id, which may
 *     differ from the one sent) with the toast "This client already has an invoice for 2026-12".
 *   - 409 NO_ACTIVE_PLACEMENTS: a warning "<client> has no placements active in 2026-12. Nothing was created."
 *   - other errors: field errors on their field, the rest in FormError.
 * Unmarked working days do not block: the draft is created and its details show the warning.
 * One id per client and month, kept across retries, so a retry after a lost response opens the same draft.
 */
export default function InvoiceNewPage() {
    const navigate = useNavigate();
    const toast = useToast();
    const [params] = useSearchParams();
    const presetMonth = params.get('month');

    const [clientId, setClientId] = useState(params.get('clientId') || '');
    const [clientName, setClientName] = useState('');
    const [month, setMonth] = useState(presetMonth && MONTH_RE.test(presetMonth) ? presetMonth : currentMonth());
    const [clientError, setClientError] = useState(null);
    const [noPlacements, setNoPlacements] = useState(null);

    const idRef = useRef({ key: null, id: null });
    const idFor = (key) => {
        if (idRef.current.key !== key) idRef.current = { key, id: crypto.randomUUID() };
        return idRef.current.id;
    };

    // useMutation keeps only `data`, so the status (201 created, 200 already existed) is passed along with it.
    const create = useMutation(async (body) => {
        const res = await createDraft(body);
        // A 200 carrying our own id is a retry of our create whose first response was lost.
        const created = res.status === 201 || Boolean(res.data && res.data.id === body.id);
        return { data: { invoice: res.data, created } };
    });

    const backTo = params.get('clientId') ? `/clients/${encodeURIComponent(params.get('clientId'))}` : '/invoices';

    function handleClientChange(value, _event, client) {
        setClientId(value);
        setClientName(client ? client.companyName : '');
        setClientError(null);
        setNoPlacements(null);
        create.reset();
    }

    function handleMonthChange(value) {
        setMonth(value);
        setNoPlacements(null);
        create.reset();
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setNoPlacements(null);
        if (!clientId) {
            setClientError('Choose a client');
            return;
        }
        const id = idFor(`${clientId}|${month}`);
        const res = await create.run({ id, clientId, billingMonth: month });
        if (res.ok) {
            const { invoice, created } = res.data;
            const openId = (invoice && invoice.id) || id;
            toast.show(created ? 'Draft created' : `This client already has an invoice for ${month}`);
            navigate(invoicePath(openId), { replace: true, state: { invoice } });
            return;
        }
        if (res.error && res.error.code === 'NO_ACTIVE_PLACEMENTS') {
            setNoPlacements({ clientName, month, message: res.error.message });
        }
    }

    const fieldErrors = create.fieldErrors || {};
    const serverError =
        create.error && create.error.code !== 'NO_ACTIVE_PLACEMENTS' && !fieldErrors.clientId && !fieldErrors.billingMonth
            ? create.error
            : null;

    return (
        <>
            <PageHeader title="New invoice" backTo={backTo} />
            <PageContent narrow>
                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    <FormError error={serverError} />
                    {noPlacements && (
                        <Alert tone="warning" title="No placements this month">
                            {noPlacements.clientName
                                ? `${noPlacements.clientName} has no placements active in ${noPlacements.month}. Nothing was created.`
                                : `${noPlacements.message}. Nothing was created.`}
                        </Alert>
                    )}
                    <Card>
                        <div className="space-y-4">
                            <ClientSelect
                                name="clientId"
                                value={clientId}
                                onChange={handleClientChange}
                                required
                                error={clientError || fieldErrors.clientId}
                            />
                            <div>
                                <p className="mb-1 block text-sm font-medium text-ink">Billing month</p>
                                <MonthPicker value={month} onChange={handleMonthChange} label="Billing month" />
                                {fieldErrors.billingMonth && (
                                    <p className="mt-1 text-sm text-danger-700">{fieldErrors.billingMonth}</p>
                                )}
                            </div>
                            <p className="text-sm text-ink-muted">
                                The draft gets one line per placement of the client active in the month, calculated from
                                attendance. If the client already has an invoice for the month, it opens instead.
                            </p>
                        </div>
                    </Card>
                    <FormActions submitLabel="Generate draft" submitting={create.running} cancelTo={backTo} />
                </form>
            </PageContent>
        </>
    );
}
