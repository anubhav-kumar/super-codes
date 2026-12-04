import { useState } from 'react';
import { getAgencyProfile } from '../../api/agency.js';
import { issueInvoice } from '../../api/invoices.js';
import useMutation from '../../hooks/useMutation.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import useResource from '../../hooks/useResource.js';
import { formatDateTime, formatMoney, todayIso } from '../../utils/format.js';
import { paymentTermsLabel } from '../clients/clientList.js';
import DateField from '../form/DateField.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import DetailList from '../ui/DetailList.jsx';
import { unmarkedNames } from './InvoiceAlerts.jsx';
import {
    AGENCY_MISSING_MESSAGE,
    AGENCY_PROFILE_PATH,
    ISSUE_AGENCY_CODES,
    addDays,
    isIsoDate,
    isIssueStale,
    paymentTermsFor,
    unmarkedWarnings,
} from './issue.js';

const NETWORK_MESSAGE =
    "Couldn't reach the server. Check your connection and try again. Trying again is safe: an invoice is never numbered twice.";

const NUMBER_TAKEN_MESSAGE =
    "The agency's next invoice number is already used by an issued invoice. Change the next invoice number in the agency profile, then issue again. Nothing was issued.";

function AgencyAlert({ title, children }) {
    return (
        <Alert
            tone="danger"
            title={title}
            action={
                <Button size="sm" variant="secondary" to={AGENCY_PROFILE_PATH}>
                    Open agency profile
                </Button>
            }
        >
            {children}
        </Alert>
    );
}

/**
 * "Issue" confirmation (F-37). Asks for the issue date (default today on this device) and says what will happen:
 * the number the invoice gets (the agency's next number, from GET /agency/profile when it loads), the expected due
 * date (issue date + the client's payment terms; the server sets the real one), the total, that the agency and
 * client details are copied, and that the invoice can't be edited afterwards. A draft with Unmarked working days
 * gets a warning: issuing does not recalculate.
 * Calls POST /invoices/{invoiceId}/issue; the confirm button is busy while it runs (no double submit) and disabled
 * offline with "Connect to the internet to issue."
 *   invoice  the draft on screen
 *   onDone(invoice)  the issued Invoice the API returned
 *   onStale(error)   404 / 409 INVOICE_NOT_DRAFT / 409 INVOICE_EMPTY: the page closes the dialog, says so, reloads
 *   onCancel()
 * 409 AGENCY_PROFILE_MISSING and INVOICE_NUMBER_TAKEN stay in the dialog with "Open agency profile"; a 400 on
 * issueDate shows on the field; anything else stays in the dialog.
 */
export default function IssueDialog({ invoice, onDone, onStale, onCancel }) {
    const { online } = useOnlineStatus();
    const [issueDate, setIssueDate] = useState(todayIso);
    const [dateError, setDateError] = useState(null);
    const profile = useResource(({ signal }) => getAgencyProfile({ signal }), []);
    const issue = useMutation((date) => issueInvoice(invoice.id, date));

    const agency = profile.status === 'loaded' ? profile.data : null;
    const profileMissing = Boolean(agency && agency.saved === false);
    const nextNumber =
        agency && agency.saved !== false && agency.invoicePrefix != null && Number.isInteger(agency.nextInvoiceNumber)
            ? `${agency.invoicePrefix}${agency.nextInvoiceNumber}`
            : null;
    const terms = paymentTermsFor(invoice, agency);
    const dueDate = terms === null ? null : addDays(issueDate, terms);
    const warnings = unmarkedWarnings(invoice);

    const error = issue.error;
    const agencyError = error && error.status === 409 && ISSUE_AGENCY_CODES.includes(error.code) ? error : null;
    const fieldError = dateError || issue.fieldErrors.issueDate || null;
    let generalError = null;
    if (error && !agencyError && !(issue.fieldErrors.issueDate && Object.keys(issue.fieldErrors).length === 1)) {
        generalError = error.offline ? NETWORK_MESSAGE : error;
    }

    async function confirm() {
        if (issue.running) return;
        if (!isIsoDate(issueDate)) {
            setDateError('Enter the issue date');
            return;
        }
        setDateError(null);
        const res = await issue.run(issueDate);
        if (res.ok) onDone(res.data);
        else if (isIssueStale(res.error)) onStale(res.error);
    }

    let numberText = "The agency's next invoice number";
    if (nextNumber) numberText = `${nextNumber} (the agency's next number)`;

    let dueText = "Issue date + the client's payment terms";
    if (dueDate) dueText = `${dueDate} (${paymentTermsLabel(terms)} after the issue date)`;
    else if (terms !== null) dueText = `${paymentTermsLabel(terms)} after the issue date`;

    const calculated = formatDateTime(invoice.calculatedAt, { seconds: false });

    return (
        <ConfirmDialog
            open
            title="Issue this invoice?"
            message="Issuing gives the invoice its number and locks it."
            confirmLabel="Issue invoice"
            busy={issue.running}
            error={generalError}
            confirmDisabled={!online || profileMissing}
            onConfirm={confirm}
            onCancel={() => {
                if (!issue.running) onCancel();
            }}
        >
            <DateField
                label="Issue date"
                name="issueDate"
                required
                value={issueDate}
                onChange={(value) => {
                    setIssueDate(value);
                    setDateError(null);
                }}
                error={fieldError}
                disabled={issue.running}
            />

            <DetailList
                items={[
                    { label: 'Invoice number', value: numberText, wide: true },
                    { label: 'Due date', value: dueText, wide: true },
                    { label: 'Total', value: formatMoney(invoice.total, invoice.currency) },
                ]}
            />

            <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
                <li>The agency and client details are copied onto the invoice as they are now.</li>
                <li>
                    After issuing, the invoice can't be edited or recalculated. Later changes to the agency profile, client,
                    placements or attendance don't change it.
                </li>
            </ul>

            {warnings.length > 0 && (
                <Alert tone="warning" title="Unmarked working days">
                    {unmarkedNames(warnings)}. Issuing does not recalculate: the lines stay as calculated
                    {calculated ? ` on ${calculated}` : ''}. To bill these days, cancel, mark attendance and recalculate
                    first.
                </Alert>
            )}

            {profileMissing && <AgencyAlert title="No agency profile">{AGENCY_MISSING_MESSAGE}</AgencyAlert>}
            {agencyError && (
                <AgencyAlert title="Not issued">
                    {agencyError.code === 'AGENCY_PROFILE_MISSING'
                        ? AGENCY_MISSING_MESSAGE
                        : NUMBER_TAKEN_MESSAGE}
                </AgencyAlert>
            )}

            {!online && <p className="text-sm text-ink-muted">Connect to the internet to issue.</p>}
        </ConfirmDialog>
    );
}
