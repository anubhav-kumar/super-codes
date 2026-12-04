import { Link } from 'react-router-dom';
import { currencyName } from '../../utils/currencies.js';
import { formatDate } from '../../utils/format.js';
import Card from '../ui/Card.jsx';
import DetailList from '../ui/DetailList.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import { INVOICE_STATUS, invoiceStatusBadge } from './invoiceStatus.js';

const LINK = 'text-primary-600 underline-offset-2 hover:text-primary-700 hover:underline';

function currencyLabel(code) {
    if (!code) return '';
    const name = currencyName(code);
    return name && name !== code ? `${code} – ${name}` : code;
}

/**
 * The "Invoice" card: client (link to the client), billing month, status, invoice number, currency, and the issue and
 * due dates once the invoice has been issued (also kept on a cancelled invoice). A draft has no number or dates yet:
 * the number row says so, and the date rows are left out.
 */
export default function InvoiceInfoCard({ invoice }) {
    const badge = invoiceStatusBadge(invoice);
    const issued = Boolean(invoice.issueDate) || invoice.status !== INVOICE_STATUS.DRAFT;
    const clientName = invoice.clientName || 'Unknown client';

    const items = [
        {
            label: 'Client',
            value: invoice.clientId ? (
                <Link to={`/clients/${encodeURIComponent(invoice.clientId)}`} className={LINK}>
                    {clientName}
                </Link>
            ) : (
                clientName
            ),
        },
        { label: 'Billing month', value: invoice.billingMonth },
        { label: 'Status', value: <StatusBadge label={badge.label} tone={badge.tone} /> },
        {
            label: 'Invoice number',
            value: invoice.invoiceNumber || (issued ? null : <span className="text-ink-muted">Given when issued</span>),
        },
    ];
    if (issued) {
        items.push(
            { label: 'Issue date', value: formatDate(invoice.issueDate) },
            { label: 'Due date', value: formatDate(invoice.dueDate) }
        );
    }
    if (invoice.status === INVOICE_STATUS.CANCELLED && invoice.cancelledAt) {
        items.push({ label: 'Cancelled on', value: formatDate(invoice.cancelledAt) });
    }
    items.push({ label: 'Currency', value: currencyLabel(invoice.currency) });

    return (
        <Card title="Invoice">
            <DetailList items={items} />
        </Card>
    );
}
