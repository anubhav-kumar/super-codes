import { FilePlus2, Plus, Receipt } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { generateDrafts } from '../api/invoices.js';
import MonthPicker from '../components/form/MonthPicker.jsx';
import GenerateDraftsResult from '../components/invoices/GenerateDraftsResult.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import Button from '../components/ui/Button.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import useMutation from '../hooks/useMutation.js';
import useOnlineStatus from '../hooks/useOnlineStatus.js';
import { currentMonth } from '../utils/format.js';

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const OFFLINE_HINT = 'Connect to the internet to generate drafts.';
const RETRY_HINT = 'Running it again does not create duplicates.';

/**
 * Invoices (/invoices, `?month=`). The list area is still the F-32 placeholder; F-34 replaces it with the month list,
 * filters and totals, and can keep the MonthPicker below as its month filter.
 *
 * "Generate drafts" (F-33, online only): a MonthPicker (default the current month, kept in `?month=`) and
 * "Generate drafts for 2026-12", which asks for confirmation and then calls POST /invoices/generate-month.
 * The response opens GenerateDraftsResult (created / skipped existing / skipped no placements, Unmarked-day warnings,
 * links to each invoice). The result is kept in this history entry's state, so Back from an opened invoice shows it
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

    const [confirming, setConfirming] = useState(false);
    const generate = useMutation((billingMonth) => generateDrafts(billingMonth));
    const result = (location.state && location.state.generateDraftsResult) || null;

    function keepState(state) {
        navigate({ pathname: location.pathname, search: location.search }, { replace: true, state });
    }

    function handleMonthChange(value) {
        const next = new URLSearchParams(params);
        next.set('month', value);
        setSearchParams(next, { replace: true });
    }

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

    function handleResultClose() {
        keepState(null);
        // F-34: reload the month list here.
    }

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

                <EmptyState
                    icon={Receipt}
                    title="Create an invoice"
                    message="Pick a client and a month to generate a draft invoice from attendance."
                    action={<Button to={newPath}>New invoice</Button>}
                />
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

            <GenerateDraftsResult result={result} onClose={handleResultClose} />
        </>
    );
}
