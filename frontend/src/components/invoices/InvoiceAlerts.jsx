import { CalendarCheck } from 'lucide-react';
import { formatDays } from '../../utils/billing.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import { INVOICE_STATUS } from './invoiceStatus.js';

/** "Priya Nair (3), John Tan (1)" from the UNMARKED_DAYS warnings. Also used by GenerateDraftsResult (F-33). */
export function unmarkedNames(warnings) {
    return warnings.map((w) => `${w.employeeName || w.employeeCode || 'Unknown employee'} (${formatDays(w.unmarkedDays)})`).join(', ');
}

/**
 * Alerts at the top of the invoice details:
 *   - a draft with Unmarked working days names the employees, with "Open attendance" for the client and month;
 *   - a cancelled invoice shows its reason.
 * Warnings come from the server (as of calculatedAt); the device does not compute them.
 */
export default function InvoiceAlerts({ invoice }) {
    const warnings = (invoice.warnings || []).filter((w) => w && w.code === 'UNMARKED_DAYS');
    const draft = invoice.status === INVOICE_STATUS.DRAFT;
    const cancelled = invoice.status === INVOICE_STATUS.CANCELLED;
    if (!(draft && warnings.length) && !cancelled) return null;

    return (
        <div className="space-y-3">
            {draft && warnings.length > 0 && (
                <Alert
                    tone="warning"
                    title="Unmarked working days"
                    action={
                        invoice.clientId && invoice.billingMonth ? (
                            <Button
                                size="sm"
                                variant="secondary"
                                icon={CalendarCheck}
                                to={`/attendance/${encodeURIComponent(invoice.clientId)}/${invoice.billingMonth}`}
                            >
                                Open attendance
                            </Button>
                        ) : null
                    }
                >
                    {unmarkedNames(warnings)}. Mark attendance, then recalculate.
                </Alert>
            )}
            {cancelled && (
                <Alert tone="info" title="Cancelled">
                    {invoice.cancelReason || 'No reason given.'}
                </Alert>
            )}
        </div>
    );
}
