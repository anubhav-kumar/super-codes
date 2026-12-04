import ListItem from '../ui/ListItem.jsx';
import Money from '../ui/Money.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import { invoiceRowTitle } from './invoiceList.js';
import { INVOICE_STATUS, invoicePath, invoiceStatusBadge } from './invoiceStatus.js';

/**
 * One invoice row (F-34): number or "Draft", the client (when `showClient`), the billing month, the total with its
 * currency and a status badge. Links to /invoices/:invoiceId. Cancelled rows are muted.
 */
export default function InvoiceListItem({ invoice, showClient = true }) {
    const badge = invoiceStatusBadge(invoice);
    return (
        <ListItem
            title={invoiceRowTitle(invoice)}
            subtitle={showClient ? invoice.clientName : invoice.billingMonth}
            meta={showClient ? invoice.billingMonth : undefined}
            muted={invoice.status === INVOICE_STATUS.CANCELLED}
            to={invoicePath(invoice.id)}
            trailing={
                <div className="flex flex-col items-end gap-1">
                    <Money amount={invoice.total} currency={invoice.currency} className="font-medium text-ink" />
                    <StatusBadge label={badge.label} tone={badge.tone} />
                </div>
            }
        />
    );
}
