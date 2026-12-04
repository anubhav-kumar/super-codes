import { Pencil } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { getClient } from '../api/clients.js';
import ClientStatusMenu from '../components/clients/ClientStatusMenu.jsx';
import { CLIENT_STATUS, clientTaxLabel, paymentTermsLabel } from '../components/clients/clientList.js';
import DetailSections from '../components/layout/DetailSections.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import DetailList from '../components/ui/DetailList.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import useResource from '../hooks/useResource.js';
import { CLIENT_DETAIL_SECTIONS } from '../sections.js';
import { countryName } from '../utils/countries.js';
import { currencyName } from '../utils/currencies.js';
import { formatDate } from '../utils/format.js';

const linkClasses = 'text-primary-600 underline-offset-2 hover:underline';

function currencyLabel(code) {
    if (!code) return '';
    const name = currencyName(code);
    return name && name !== code ? `${code} – ${name}` : code;
}

/**
 * Client details (F-15, /clients/:clientId). Shows every Client field in cards (Billing, Address, Contact,
 * Tax registration number, Notes), then the sections other pipelines register in CLIENT_DETAIL_SECTIONS
 * (P-06 contracts, P-08 invoices). Read offline: a client opened before is shown from the cache with the
 * stale-data notice. A missing client shows "Client not found". The header's "Edit" opens F-16, and its
 * overflow menu archives or restores the client (F-17). The "Archived" notice sits in the body, so the header
 * keeps room for its two actions on phones.
 */
export default function ClientDetailsPage() {
    const { clientId } = useParams();
    const resource = useResource(({ signal }) => getClient(clientId, { signal }), [clientId]);
    const client = resource.status === 'loaded' ? resource.data : null;

    return (
        <>
            <PageHeader
                title={client ? client.companyName : 'Client'}
                subtitle={client ? countryName(client.country) : undefined}
                backTo="/clients"
                actions={
                    client ? (
                        <>
                            <Button size="sm" variant="secondary" icon={Pencil} to={`/clients/${encodeURIComponent(client.id)}/edit`}>
                                Edit
                            </Button>
                            <ClientStatusMenu client={client} onChanged={() => resource.reload()} />
                        </>
                    ) : null
                }
            />
            <PageContent>
                <ResourceView
                    resource={resource}
                    skeleton={<Skeleton variant="detail" />}
                    notFoundTitle="Client not found"
                    notFoundMessage="Check the link, or find the client in the Clients list."
                    notFoundAction={
                        <Button variant="secondary" to="/clients">
                            Back to clients
                        </Button>
                    }
                >
                    {(data) => <ClientDetails client={data} />}
                </ResourceView>
            </PageContent>
        </>
    );
}

function ClientDetails({ client }) {
    const email = client.contactEmail;
    const phone = client.contactPhone;
    const added = formatDate(client.createdAt);
    const updated = formatDate(client.updatedAt);

    return (
        <>
            {client.status === CLIENT_STATUS.ARCHIVED && (
                <Alert title="Archived">
                    This client is in the Archived list and can't get new contracts. Restore it from More actions (⋮) at the top.
                </Alert>
            )}

            <div className="grid gap-4 md:grid-cols-2">
                <Card title="Billing">
                    <DetailList
                        items={[
                            { label: 'Billing currency', value: currencyLabel(client.billingCurrency) },
                            { label: 'Tax', value: clientTaxLabel(client) },
                            { label: 'Payment terms', value: paymentTermsLabel(client.paymentTermsDays) },
                        ]}
                    />
                </Card>

                <Card title="Address">
                    <DetailList
                        items={[
                            { label: 'Billing address', value: client.billingAddress, wide: true },
                            { label: 'Country', value: countryName(client.country), wide: true },
                        ]}
                    />
                </Card>

                <Card title="Contact">
                    <DetailList
                        items={[
                            { label: 'Contact person', value: client.contactName },
                            {
                                label: 'Email',
                                value: email ? (
                                    <a href={`mailto:${email}`} className={linkClasses}>
                                        {email}
                                    </a>
                                ) : null,
                            },
                            {
                                label: 'Phone',
                                value: phone ? (
                                    <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className={`${linkClasses} tabular-nums`}>
                                        {phone}
                                    </a>
                                ) : null,
                            },
                        ]}
                    />
                </Card>

                <Card title="Tax registration number">
                    {client.taxRegistrationNumber ? (
                        <p className="text-sm break-words text-ink">{client.taxRegistrationNumber}</p>
                    ) : (
                        <p className="text-sm text-ink-muted">Not added</p>
                    )}
                </Card>

                <Card title="Notes" className="md:col-span-2">
                    {client.notes ? (
                        <p className="text-sm break-words whitespace-pre-line text-ink">{client.notes}</p>
                    ) : (
                        <p className="text-sm text-ink-muted">No notes</p>
                    )}
                </Card>
            </div>

            {(added || updated) && (
                <p className="text-xs text-ink-muted tabular-nums">
                    {[added && `Added ${added}`, updated && updated !== added && `Updated ${updated}`]
                        .filter(Boolean)
                        .join(' · ')}
                </p>
            )}

            <DetailSections sections={CLIENT_DETAIL_SECTIONS} props={{ client }} />
        </>
    );
}
