import { useNavigate, useParams } from 'react-router-dom';
import { getContract, updateContract } from '../api/contracts.js';
import ContractForm, { contractFormToUpdateBody, contractToForm } from '../components/contracts/ContractForm.jsx';
import { CONTRACT_STATUS, namedPlacements } from '../components/contracts/contractList.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';

const WEEKLY_OFF_HINT = 'Changes apply to attendance and to drafts calculated after this.';

/** Banner text for errors the form does not show on a field. */
function describeError(error, contract) {
    if (error && error.code === 'PLACEMENT_OUTSIDE_CONTRACT') {
        const names = namedPlacements(error, contract.placements);
        const list = names.length ? `: ${names.join(', ')}` : '';
        return `Some placements would fall outside the new dates${list}. Change or end those placements first. To end the contract and its running placements together, use End contract on its details instead.`;
    }
    if (error && error.code === 'CONTRACT_NOT_FOUND') return 'This contract no longer exists.';
    return null;
}

/**
 * Edit a contract (F-24, /contracts/:contractId/edit). Online only. Loads the contract (the same cached
 * GET /contracts/{contractId} as its details screen), fills the shared ContractForm, and saves with a full replace
 * (PUT /contracts/{contractId}). Reference, dates, weekly off days and notes can change, with the same checks as
 * creating; the client is shown read-only. An Ended contract can still be corrected but keeps an end date.
 * Opened offline, it shows the cached contract with Save disabled ("Connect to the internet to save.").
 * After saving: back to the details screen (which loads the contract again, refreshing the cached copy) with "Saved".
 */
export default function ContractEditPage() {
    const { contractId } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const resource = useResource(({ signal }) => getContract(contractId, { signal }), [contractId]);
    const contract = resource.status === 'loaded' ? resource.data : null;
    const detailsPath = `/contracts/${encodeURIComponent(contractId)}`;

    const save = useMutation((body) => updateContract(contractId, body));

    async function handleSubmit(body) {
        const res = await save.run(body);
        if (res.ok) {
            toast.show('Saved');
            navigate(detailsPath, { replace: true });
        }
        return res;
    }

    return (
        <>
            <PageHeader
                title="Edit contract"
                subtitle={contract ? [contract.reference, contract.clientName].filter(Boolean).join(' · ') : undefined}
                backTo={detailsPath}
            />
            <PageContent narrow>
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
                    {(data) => {
                        const ended = data.status === CONTRACT_STATUS.ENDED;
                        return (
                            <>
                                {ended && (
                                    <Alert title="This contract has ended">
                                        You can still correct its terms. It keeps an end date.
                                    </Alert>
                                )}
                                <ContractForm
                                    key={data.id}
                                    initialValues={contractToForm(data)}
                                    lockedClient={{ name: data.clientName, currency: data.currency }}
                                    toBody={contractFormToUpdateBody}
                                    endDateRequired={ended}
                                    endDateHint={
                                        ended
                                            ? 'An ended contract keeps an end date.'
                                            : 'Leave empty for an open-ended contract. To end the contract now, use End contract on its details.'
                                    }
                                    weeklyOffDaysHint={WEEKLY_OFF_HINT}
                                    describeError={(error) => describeError(error, data)}
                                    save={save}
                                    onSubmit={handleSubmit}
                                    submitLabel="Save"
                                    cancelTo={detailsPath}
                                />
                            </>
                        );
                    }}
                </ResourceView>
            </PageContent>
        </>
    );
}
