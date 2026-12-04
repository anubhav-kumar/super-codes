import { useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getContract } from '../api/contracts.js';
import { createPlacement } from '../api/placements.js';
import { CONTRACT_STATUS } from '../components/contracts/contractList.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import PlacementForm, { emptyPlacementForm } from '../components/placements/PlacementForm.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';

/**
 * Onboard an employee onto a contract (F-25, /contracts/:contractId/placements/new). Online only.
 * Loads the contract (the same cached GET /contracts/{contractId} as its details screen) for its dates, currency
 * and placements, then shows the shared PlacementForm. An Ended contract shows an Alert and no form.
 * Opened offline, the form shows with Save disabled ("Connect to the internet to save.").
 *
 * One client-generated id per visit, so a retry after a lost response returns the placement already created (200).
 * After saving: back to contract details (replace) with "Employee added". The created Placement is passed in
 * location.state.placement, because the contract's placements come from an eventually consistent index and the
 * first GET after the create can miss it; contract details merges it until a load includes it.
 */
export default function PlacementNewPage() {
    const { contractId } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const resource = useResource(({ signal }) => getContract(contractId, { signal }), [contractId]);
    const contract = resource.status === 'loaded' ? resource.data : null;
    const detailsPath = `/contracts/${encodeURIComponent(contractId)}`;

    const idRef = useRef(null);
    if (!idRef.current) idRef.current = crypto.randomUUID();

    const create = useMutation((body) => createPlacement(contractId, body));

    async function handleSubmit(body) {
        const res = await create.run({ id: idRef.current, ...body });
        if (res.ok) {
            const placement = res.data && res.data.id ? res.data : null;
            toast.show('Employee added');
            navigate(detailsPath, { replace: true, state: { placement } });
        } else if (res.error && res.error.code === 'CONTRACT_ENDED') {
            // The contract ended since it was loaded: reload it, so the screen shows the Ended notice.
            resource.reload();
        }
        return res;
    }

    return (
        <>
            <PageHeader
                title="Onboard employee"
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
                    {(data) =>
                        data.status === CONTRACT_STATUS.ENDED ? (
                            <Alert
                                tone="warning"
                                title="This contract has ended"
                                action={
                                    <Button size="sm" variant="secondary" to={detailsPath}>
                                        Back to contract
                                    </Button>
                                }
                            >
                                Ended contracts can't get new placements.
                            </Alert>
                        ) : (
                            <PlacementForm
                                key={data.id}
                                contract={data}
                                initialValues={emptyPlacementForm(data)}
                                save={create}
                                onSubmit={handleSubmit}
                                submitLabel="Add employee"
                                cancelTo={detailsPath}
                            />
                        )
                    }
                </ResourceView>
            </PageContent>
        </>
    );
}
