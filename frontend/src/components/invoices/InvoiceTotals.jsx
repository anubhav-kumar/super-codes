import { clientTaxLabel } from '../clients/clientList.js';
import Card from '../ui/Card.jsx';
import Money from '../ui/Money.jsx';

/** Subtotal, "VAT 15%" with the tax amount, and the total with the currency. All from the server. */
export default function InvoiceTotals({ invoice }) {
    const currency = invoice.currency;
    const taxLabel = clientTaxLabel({ taxLabel: invoice.taxLabel, taxRate: invoice.taxRate }) || 'Tax';
    const row = 'flex items-baseline justify-between gap-3 text-sm';
    return (
        <Card title="Totals">
            <dl className="space-y-2">
                <div className={row}>
                    <dt className="text-ink-muted">Subtotal</dt>
                    <dd>
                        <Money amount={invoice.subtotal} currency={currency} className="text-ink" />
                    </dd>
                </div>
                <div className={row}>
                    <dt className="text-ink-muted">{taxLabel}</dt>
                    <dd>
                        <Money amount={invoice.taxAmount} currency={currency} className="text-ink" />
                    </dd>
                </div>
                <div className={`${row} border-t border-line pt-2 text-base`}>
                    <dt className="font-semibold text-ink">Total</dt>
                    <dd>
                        <Money amount={invoice.total} currency={currency} className="font-semibold text-ink" />
                    </dd>
                </div>
            </dl>
        </Card>
    );
}
