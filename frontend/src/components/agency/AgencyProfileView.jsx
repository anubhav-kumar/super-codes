import Card from '../ui/Card.jsx';
import DetailList from '../ui/DetailList.jsx';
import MaskedValue from '../ui/MaskedValue.jsx';
import { countryName } from '../../utils/countries.js';

const days = (n) => (n === null || n === undefined ? null : `${n} ${n === 1 ? 'day' : 'days'}`);

/** A 32 px square of the brand color with its hex value. */
export function ColorSwatch({ color, className = '' }) {
    return (
        <span
            aria-hidden="true"
            className={`inline-block h-8 w-8 shrink-0 rounded-md border border-line ${className}`}
            style={color ? { backgroundColor: color } : undefined}
        />
    );
}

/**
 * Read-only agency profile (F-06): Company, Contact, Bank details, Branding and Invoice settings cards.
 * `logoCard` (F-07) is rendered after the Branding card.
 */
export default function AgencyProfileView({ profile, logoCard = null }) {
    const bank = profile.bank || {};
    const nextNumber =
        profile.nextInvoiceNumber === null || profile.nextInvoiceNumber === undefined
            ? null
            : `${profile.invoicePrefix || ''}${profile.nextInvoiceNumber}`;

    return (
        <div className="grid gap-4 md:grid-cols-2">
            <Card title="Company" className="md:col-span-2">
                <DetailList
                    items={[
                        { label: 'Legal name', value: profile.legalName },
                        { label: 'Trading name', value: profile.tradingName },
                        { label: 'Registered address', value: profile.registeredAddress, wide: true },
                        { label: 'Country', value: countryName(profile.country) },
                        { label: 'Company registration number', value: profile.companyRegistrationNumber },
                        { label: 'Tax registration number', value: profile.taxRegistrationNumber },
                    ]}
                />
            </Card>

            <Card title="Contact">
                <DetailList
                    items={[
                        { label: 'Email', value: profile.contactEmail },
                        { label: 'Phone', value: profile.contactPhone },
                    ]}
                />
            </Card>

            <Card title="Bank details for client payments">
                <DetailList
                    items={[
                        { label: 'Bank name', value: bank.bankName },
                        { label: 'Account name', value: bank.accountName },
                        {
                            label: 'Account number or IBAN',
                            value: bank.accountNumber ? <MaskedValue value={bank.accountNumber} /> : null,
                        },
                        { label: 'SWIFT code', value: bank.swiftCode },
                    ]}
                />
            </Card>

            <Card title="Branding">
                <DetailList
                    items={[
                        {
                            label: 'Brand color',
                            value: profile.brandColor ? (
                                <span className="inline-flex items-center gap-2">
                                    <ColorSwatch color={profile.brandColor} />
                                    <span className="font-mono">{profile.brandColor}</span>
                                </span>
                            ) : null,
                        },
                    ]}
                />
            </Card>

            {logoCard}

            <Card title="Invoice settings" className={logoCard ? 'md:col-span-2' : ''}>
                <DetailList
                    items={[
                        { label: 'Next invoice', value: nextNumber },
                        { label: 'Payment terms', value: days(profile.defaultPaymentTermsDays) },
                        { label: 'Footer note', value: profile.invoiceFooterNote, wide: true },
                    ]}
                />
            </Card>
        </div>
    );
}
