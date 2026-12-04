import { paymentTermsLabel } from '../clients/clientList.js';
import { countryName } from '../../utils/countries.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import DetailList from '../ui/DetailList.jsx';
import MaskedValue from '../ui/MaskedValue.jsx';
import { INVOICE_STATUS } from './invoiceStatus.js';

const LINK = 'text-primary-600 underline-offset-2 hover:text-primary-700 hover:underline';

const hasValue = (v) => v !== null && v !== undefined && v !== '';

function EmailLink({ email }) {
    if (!email) return null;
    return (
        <a href={`mailto:${email}`} className={LINK}>
            {email}
        </a>
    );
}

function PhoneLink({ phone }) {
    if (!phone) return null;
    return (
        <a href={`tel:${String(phone).replace(/[^\d+]/g, '')}`} className={`${LINK} tabular-nums`}>
            {phone}
        </a>
    );
}

/**
 * Where the details come from. The API sends, for a DRAFT, the current client and agency profile, and for an
 * ISSUED or CANCELLED invoice the copy taken when it was issued. The screen shows them as sent.
 */
function sourceNote(invoice, what) {
    if (invoice.status === INVOICE_STATUS.DRAFT) {
        return `Current ${what} details. They are copied onto the invoice when it is issued.`;
    }
    return 'As copied onto the invoice when it was issued.';
}

function Note({ children }) {
    return <p className="mt-3 text-xs text-ink-muted">{children}</p>;
}

/** "Bill to": the client's billing details from invoice.client. */
export function BillToCard({ invoice }) {
    const c = invoice.client || {};
    const anything = ['companyName', 'billingAddress', 'country', 'contactName', 'contactEmail', 'contactPhone', 'taxRegistrationNumber'].some(
        (k) => hasValue(c[k])
    );

    return (
        <Card title="Bill to">
            {anything ? (
                <DetailList
                    items={[
                        { label: 'Company', value: c.companyName || invoice.clientName, wide: true },
                        { label: 'Billing address', value: c.billingAddress, wide: true },
                        { label: 'Country', value: c.country ? countryName(c.country) : null },
                        { label: 'Tax registration number', value: c.taxRegistrationNumber },
                        { label: 'Contact person', value: c.contactName },
                        { label: 'Email', value: c.contactEmail ? <EmailLink email={c.contactEmail} /> : null },
                        { label: 'Phone', value: c.contactPhone ? <PhoneLink phone={c.contactPhone} /> : null },
                        { label: 'Payment terms', value: paymentTermsLabel(c.paymentTermsDays) },
                    ]}
                />
            ) : (
                <p className="text-sm text-ink-muted">No client details on this invoice.</p>
            )}
            <Note>{sourceNote(invoice, 'client')}</Note>
        </Card>
    );
}

/** "From": the agency's details and bank account from invoice.agency (every field may be null). */
export function FromCard({ invoice }) {
    const a = invoice.agency || {};
    const bank = a.bank || {};
    const draft = invoice.status === INVOICE_STATUS.DRAFT;
    const hasProfile = ['legalName', 'tradingName', 'registeredAddress', 'contactEmail', 'contactPhone'].some((k) => hasValue(a[k]));
    const hasBank = ['bankName', 'accountName', 'accountNumber', 'swiftCode'].some((k) => hasValue(bank[k]));

    if (!hasProfile && !hasBank) {
        return (
            <Card title="From">
                <p className="text-sm text-ink-muted">
                    {draft
                        ? 'No agency profile yet. Save it before issuing invoices.'
                        : 'No agency details were copied onto this invoice.'}
                </p>
                {draft && (
                    <div className="mt-3">
                        <Button size="sm" variant="secondary" to="/settings/agency">
                            Open agency profile
                        </Button>
                    </div>
                )}
            </Card>
        );
    }

    // "Legal name · Trading name" when both are set and differ.
    const name = [a.legalName, a.tradingName !== a.legalName ? a.tradingName : null].filter(Boolean).join(' · ');

    return (
        <Card title="From">
            <DetailList
                items={[
                    { label: 'Agency', value: name, wide: true },
                    { label: 'Registered address', value: a.registeredAddress, wide: true },
                    { label: 'Country', value: a.country ? countryName(a.country) : null },
                    { label: 'Company registration number', value: a.companyRegistrationNumber },
                    { label: 'Tax registration number', value: a.taxRegistrationNumber },
                    { label: 'Email', value: a.contactEmail ? <EmailLink email={a.contactEmail} /> : null },
                    { label: 'Phone', value: a.contactPhone ? <PhoneLink phone={a.contactPhone} /> : null },
                ]}
            />
            <h3 className="mt-4 mb-2 text-sm font-semibold text-ink">Pay to</h3>
            {hasBank ? (
                <DetailList
                    items={[
                        { label: 'Bank', value: bank.bankName },
                        { label: 'Account name', value: bank.accountName },
                        { label: 'Account number', value: bank.accountNumber ? <MaskedValue value={bank.accountNumber} /> : null },
                        { label: 'SWIFT code', value: bank.swiftCode },
                    ]}
                />
            ) : (
                <p className="text-sm text-ink-muted">No bank details.</p>
            )}
            <Note>{sourceNote(invoice, 'agency')}</Note>
        </Card>
    );
}
