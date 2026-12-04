import { CircleStop, Pencil, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { getContract } from '../api/contracts.js';
import { CONTRACT_STATUS, contractStatusBadge } from '../components/contracts/contractList.js';
import EndContractDialog from '../components/contracts/EndContractDialog.jsx';
import { formatWeekdays } from '../components/contracts/WeekdayPicker.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ContractPlacementRow from '../components/placements/ContractPlacementRow.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import DetailList from '../components/ui/DetailList.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';
import { currencyName } from '../utils/currencies.js';
import { formatDate, todayIso } from '../utils/format.js';
import { currentFirst, isCurrent } from '../utils/placements.js';

const LINK = 'text-primary-600 underline-offset-2 hover:text-primary-700 hover:underline';

function currencyLabel(code) {
    if (!code) return '';
    const name = currencyName(code);
    return name && name !== code ? `${code} – ${name}` : code;
}

/** Header title: the reference, with the status badge next to it. */
function Title({ contract }) {
    const badge = contractStatusBadge(contract);
    return (
        <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{contract.reference}</span>
            <StatusBadge label={badge.label} tone={badge.tone} />
        </span>
    );
}

/** The client name as a link to the client. A missing client (clientName null) shows "Unknown client". */
function ClientLink({ contract }) {
    if (!contract.clientId || !contract.clientName) return contract.clientName || 'Unknown client';
    return (
        <Link to={`/clients/${encodeURIComponent(contract.clientId)}`} className={LINK}>
            {contract.clientName}
        </Link>
    );
}

/**
 * Contract details (F-23, /contracts/:contractId). One call, GET /contracts/{contractId}, returns the contract
 * with its placements embedded. Shows the header (reference + status badge, the client as a link), a Terms card
 * (client, reference, start, end, status, weekly off days, currency, notes) and a Placements card (current
 * placements first, then upcoming and ended ones, each newest start first; the employee name links to the
 * employee). Read offline: a contract opened before is shown from the service worker cache with the stale-data
 * notice; one never opened shows UnavailableOffline. An unknown contract shows "Contract not found".
 *
 * F-24: the header has "Edit" (to /contracts/:contractId/edit) and, on Active contracts, "End contract", which
 * opens EndContractDialog. Both are online only: offline, the edit screen disables Save and the dialog disables
 * its confirm button, each with a "Connect to the internet to …" hint. After ending, the page shows the
 * ContractDetails the API returned and reloads the contract (a network GET that also refreshes the cached copy
 * the Contracts list and this screen read offline).
 *
 * Later P-06 features plug in at the marked places:
 *   F-25 Onboard employee       -> "Add employee" in the Placements card `actions`
 *   F-26 Edit or end placement  -> the `action` slot of each ContractPlacementRow
 * No other pipeline registers sections on contract details (frontend plan section 3), so this page renders
 * no DetailSections.
 */
export default function ContractDetailsPage() {
    const { contractId } = useParams();
    const location = useLocation();
    const toast = useToast();
    const [ending, setEnding] = useState(false);
    // The ContractDetails returned by POST .../end, shown until a load returns the contract as Ended
    // (e.g. when the reload after ending is answered from the stale cached copy).
    const [endedDetails, setEndedDetails] = useState(null);
    const loaded = useResource(({ signal }) => getContract(contractId, { signal }), [contractId]);
    const useEnded =
        loaded.status === 'loaded' &&
        endedDetails &&
        endedDetails.id === contractId &&
        !(loaded.data && loaded.data.status === CONTRACT_STATUS.ENDED);
    const resource = useEnded ? { ...loaded, data: endedDetails } : loaded;
    const contract = resource.status === 'loaded' ? resource.data : null;

    // Right after F-21 creates a contract, its reference and client are known before the details load.
    const state = location.state && location.state.contract;
    const created = resource.status === 'loading' && state && state.id === contractId ? state : null;

    let title = 'Contract';
    let subtitle;
    if (contract) {
        title = <Title contract={contract} />;
        subtitle = <ClientLink contract={contract} />;
    } else if (created) {
        title = created.reference;
        subtitle = created.clientName || undefined;
    }

    return (
        <>
            <PageHeader
                title={title}
                subtitle={subtitle}
                backTo="/contracts"
                actions={
                    contract ? (
                        <>
                            <Button
                                size="sm"
                                variant="secondary"
                                icon={Pencil}
                                to={`/contracts/${encodeURIComponent(contract.id)}/edit`}
                            >
                                Edit
                            </Button>
                            {contract.status !== CONTRACT_STATUS.ENDED && (
                                <Button size="sm" variant="secondary" icon={CircleStop} onClick={() => setEnding(true)}>
                                    End contract
                                </Button>
                            )}
                        </>
                    ) : null
                }
            />
            {contract && ending && contract.status !== CONTRACT_STATUS.ENDED && (
                <EndContractDialog
                    contract={contract}
                    open
                    onCancel={({ stale } = {}) => {
                        setEnding(false);
                        if (stale) resource.reload();
                    }}
                    onEnded={(details) => {
                        setEnding(false);
                        if (details && details.id === contractId) setEndedDetails(details);
                        toast.show('Contract ended');
                        resource.reload();
                    }}
                />
            )}
            <PageContent>
                <ResourceView
                    resource={resource}
                    skeleton={<Skeleton variant="detail" />}
                    notFoundTitle="Contract not found"
                    notFoundMessage="Check the link, or find the contract in the Contracts list."
                    notFoundAction={
                        <Button variant="secondary" to="/contracts">
                            Back to contracts
                        </Button>
                    }
                >
                    {(data) => <ContractDetails contract={data} />}
                </ResourceView>
            </PageContent>
        </>
    );
}

function ContractDetails({ contract }) {
    const today = todayIso();
    const placements = useMemo(() => currentFirst(contract.placements, today), [contract.placements, today]);
    const currentCount = placements.filter((p) => isCurrent(p, today)).length;
    const badge = contractStatusBadge(contract);
    const ended = contract.status === CONTRACT_STATUS.ENDED;

    return (
        <>
            <Card title="Terms">
                <DetailList
                    items={[
                        { label: 'Client', value: <ClientLink contract={contract} /> },
                        { label: 'Reference', value: contract.reference },
                        { label: 'Start date', value: formatDate(contract.startDate) },
                        { label: 'End date', value: contract.endDate ? formatDate(contract.endDate) : 'Open (no end date)' },
                        {
                            label: 'Status',
                            value: ended && contract.endedAt ? `${badge.label} on ${formatDate(contract.endedAt)}` : badge.label,
                        },
                        { label: 'Weekly off days', value: formatWeekdays(contract.weeklyOffDays) },
                        { label: 'Currency', value: currencyLabel(contract.currency) },
                        { label: 'Notes', value: contract.notes, wide: true },
                    ]}
                />
            </Card>

            {/* F-25: pass `actions` to this Card: "Add employee" (to /contracts/:contractId/placements/new),
                disabled on Ended contracts with "This contract has ended." */}
            <Card title={placements.length ? `Placements · ${currentCount} current` : 'Placements'} padded={false}>
                {placements.length === 0 ? (
                    <div className="flex items-center gap-3 px-4 py-4 text-sm text-ink-muted">
                        <Users aria-hidden="true" className="h-5 w-5 shrink-0" />
                        <p>No employees placed on this contract yet</p>
                    </div>
                ) : (
                    <ul className="divide-y divide-line">
                        {placements.map((p) => (
                            // F-26: pass `action` to edit or end this placement (to /placements/:placementId/edit).
                            <ContractPlacementRow key={p.id} placement={p} currency={contract.currency} today={today} />
                        ))}
                    </ul>
                )}
            </Card>
        </>
    );
}
