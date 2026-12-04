import { RefreshCw, TriangleAlert } from 'lucide-react';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ListItem from '../ui/ListItem.jsx';
import Money from '../ui/Money.jsx';
import Sheet from '../ui/Sheet.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import { unmarkedNames } from './InvoiceAlerts.jsx';
import { invoicePath, invoiceStatusBadge } from './invoiceStatus.js';

const list = (value) => (Array.isArray(value) ? value : []);
const unmarked = (warnings) => list(warnings).filter((w) => w && w.code === 'UNMARKED_DAYS');

function Group({ title, count, children }) {
    if (count === 0) return null;
    return (
        <Card title={`${title} (${count})`} padded={false}>
            <ul className="divide-y divide-line">{children}</ul>
        </Card>
    );
}

const FAILED_FALLBACK = {
    TOO_MANY_PLACEMENTS: 'This client has more than 300 placements active in this month',
    NOT_PROCESSED: 'Not reached in this run because of the time limit; run it again',
    INTERNAL_ERROR: 'Something went wrong for this client; run it again',
};

/**
 * Result sheet of "Generate drafts" (F-33), from the POST /invoices/generate-month response:
 *   - "Drafts created (n)": client, total, and its Unmarked-day warnings; each row opens the draft.
 *   - "Skipped: invoice already exists (n)": client and status; each row opens the existing invoice.
 *   - "Skipped: no placements (n)": client only.
 *   - "Not generated (n)" (the backend's `failed` list: TOO_MANY_PLACEMENTS, INTERNAL_ERROR, NOT_PROCESSED when the
 *     run hit its time limit): client and the server's message. When it is not empty, an Alert offers "Run again"
 *     (`onRunAgain`, busy while `running`, disabled when `runAgainDisabled`, with `runAgainHint` / `runAgainError`
 *     under it). Running again creates no duplicates: clients already done come back as skipped.
 * Every list is shown in the server's order (sorted by clientName). Amounts and warnings come from the server.
 */
export default function GenerateDraftsResult({
    result,
    onClose,
    onRunAgain,
    running = false,
    runAgainDisabled = false,
    runAgainHint = null,
    runAgainError = null,
}) {
    const open = Boolean(result);
    const month = (result && result.billingMonth) || '';
    const created = list(result && result.created);
    const existing = list(result && result.skippedExisting);
    const noPlacements = list(result && result.skippedNoPlacements);
    const failed = list(result && result.failed);
    const withWarnings = created.filter((c) => unmarked(c.warnings).length > 0).length;
    const skipped = existing.length + noPlacements.length;
    const nothing = created.length + skipped + failed.length === 0;

    return (
        <Sheet
            open={open}
            onClose={onClose}
            title={`Drafts for ${month}`}
            footer={<Button onClick={onClose}>Done</Button>}
        >
            {open && (
                <div className="space-y-4">
                    {nothing ? (
                        <Alert tone="info" title="Nothing to generate">
                            There are no Active clients. Nothing was created.
                        </Alert>
                    ) : (
                        <p className="text-sm text-ink">
                            {created.length === 1 ? '1 draft created' : `${created.length} drafts created`}
                            {skipped > 0 && `, ${skipped} ${skipped === 1 ? 'client' : 'clients'} skipped`}
                            {failed.length > 0 && `, ${failed.length} not generated`}.
                        </p>
                    )}
                    {failed.length > 0 && (
                        <Alert
                            tone="danger"
                            title={failed.length === 1 ? '1 client not generated' : `${failed.length} clients not generated`}
                            action={
                                onRunAgain ? (
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        icon={RefreshCw}
                                        loading={running}
                                        disabled={runAgainDisabled || running}
                                        onClick={onRunAgain}
                                    >
                                        Run again
                                    </Button>
                                ) : null
                            }
                        >
                            Run it again to finish them. It creates no duplicates: clients already done are skipped.
                            {runAgainError && <span className="mt-1 block font-medium">{runAgainError}</span>}
                            {!runAgainError && runAgainHint && <span className="mt-1 block">{runAgainHint}</span>}
                        </Alert>
                    )}
                    {withWarnings > 0 && (
                        <Alert tone="warning" title="Unmarked working days">
                            {withWarnings === 1 ? '1 draft has' : `${withWarnings} drafts have`} working days with no
                            attendance. Mark attendance, then recalculate the draft.
                        </Alert>
                    )}

                    <Group title="Drafts created" count={created.length}>
                        {created.map((c) => {
                            const warnings = unmarked(c.warnings);
                            return (
                                <ListItem
                                    key={c.invoiceId || c.clientId}
                                    title={c.clientName}
                                    subtitle={
                                        warnings.length > 0 ? (
                                            <span className="flex min-w-0 items-center gap-1 text-warning-700">
                                                <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                                                <span className="truncate">Unmarked: {unmarkedNames(warnings)}</span>
                                            </span>
                                        ) : (
                                            'Draft'
                                        )
                                    }
                                    trailing={<Money amount={c.total} currency={c.currency} />}
                                    to={c.invoiceId ? invoicePath(c.invoiceId) : undefined}
                                />
                            );
                        })}
                    </Group>

                    <Group title="Skipped: invoice already exists" count={existing.length}>
                        {existing.map((c) => {
                            const badge = invoiceStatusBadge(c);
                            return (
                                <ListItem
                                    key={c.invoiceId || c.clientId}
                                    title={c.clientName}
                                    trailing={<StatusBadge label={badge.label} tone={badge.tone} />}
                                    to={c.invoiceId ? invoicePath(c.invoiceId) : undefined}
                                />
                            );
                        })}
                    </Group>

                    <Group title="Skipped: no placements" count={noPlacements.length}>
                        {noPlacements.map((c) => (
                            <ListItem key={c.clientId} title={c.clientName} subtitle={`No placements active in ${month}`} muted />
                        ))}
                    </Group>

                    <Group title="Not generated" count={failed.length}>
                        {failed.map((c) => (
                            <li key={c.clientId} className="px-4 py-3">
                                <p className="text-sm font-medium text-ink sm:text-base">{c.clientName || 'Unknown client'}</p>
                                <p className="text-sm break-words text-danger-700">
                                    {c.message || FAILED_FALLBACK[c.code] || 'Not generated; run it again'}
                                </p>
                            </li>
                        ))}
                    </Group>
                </div>
            )}
        </Sheet>
    );
}
