import { CircleStop, UserX } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { getContract } from '../api/contracts.js';
import { updatePlacement } from '../api/placements.js';
import { CONTRACT_STATUS } from '../components/contracts/contractList.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import EndPlacementDialog from '../components/placements/EndPlacementDialog.jsx';
import PlacementForm, { placementFormToUpdateBody, placementToForm } from '../components/placements/PlacementForm.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';
import { formatDate, todayIso } from '../utils/format.js';
import { isEnded, mergeWrittenPlacement } from '../utils/placements.js';

const RATE_CHANGE_HINT =
    'To change the rate from a date, end this placement the day before, then onboard the employee again with the new rate.';

function describeError(error) {
    if (error && error.code === 'PLACEMENT_NOT_FOUND') return 'This placement no longer exists. Go back to the contract.';
    return null;
}

/**
 * Edit or end a placement (F-26, /contracts/:contractId/placements/:placementId/edit). Online only.
 *
 * There is no GET for one placement, so the screen loads the contract (the same cached GET /contracts/{contractId}
 * as its details screen) and takes the placement from its placements. The contract also gives the date bounds,
 * the currency and the other placements (overlap names). The row link on contract details passes the Placement it
 * shows in location.state.placement; it is used when the loaded contract does not list it yet (index lag right
 * after onboarding) or lists an older copy.
 *
 * - The shared PlacementForm with the employee read-only: role, rate type, rate and dates, same checks as onboarding.
 *   Saved with a full replace, PUT /contracts/placements/{placementId}; an empty end date is sent as null.
 * - Info Alert: a rate change from a date is done by ending this placement and onboarding the employee again.
 *   On an Ended contract (no new placements) it says the placement can still be corrected instead.
 * - "End placement" (next to Save, hidden once the placement has ended) opens EndPlacementDialog.
 * - Offline: the cached contract shows, Save is disabled ("Connect to the internet to save.") and the end dialog
 *   disables its confirm button.
 * After saving or ending: back to contract details (replace) with a toast, passing the returned Placement in
 * location.state.placement, so details shows it until a load of the contract agrees.
 */
export default function PlacementEditPage() {
    const { contractId, placementId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const toast = useToast();
    const [ending, setEnding] = useState(false);
    const resource = useResource(({ signal }) => getContract(contractId, { signal }), [contractId]);
    const detailsPath = `/contracts/${encodeURIComponent(contractId)}`;

    const passed = location.state && location.state.placement;
    const fromState =
        passed && passed.id === placementId && passed.contractId === contractId ? passed : null;

    let contract = null;
    let placement = null;
    if (resource.status === 'loaded' && resource.data) {
        const merged = mergeWrittenPlacement(resource.data.placements, fromState);
        contract = { ...resource.data, placements: merged.placements };
        placement = merged.placements.find((p) => p.id === placementId) || null;
    }

    const save = useMutation((body) => updatePlacement(placementId, body));

    function backToContract(updated, message) {
        toast.show(message);
        const state = updated && updated.id ? { placement: updated } : undefined;
        navigate(detailsPath, { replace: true, state });
    }

    async function handleSubmit(body) {
        const res = await save.run(body);
        if (res.ok) backToContract(res.data, 'Saved');
        return res;
    }

    const subtitle = placement
        ? [placement.employeeName || 'Unknown employee', contract.reference].filter(Boolean).join(' · ')
        : undefined;

    return (
        <>
            <PageHeader title="Edit placement" subtitle={subtitle} backTo={detailsPath} />
            {contract && placement && ending && (
                <EndPlacementDialog
                    placement={placement}
                    contract={contract}
                    open
                    onCancel={() => setEnding(false)}
                    onEnded={(updated) => {
                        setEnding(false);
                        backToContract(updated, 'Placement ended');
                    }}
                />
            )}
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
                    {() =>
                        placement ? (
                            <PlacementEdit
                                contract={contract}
                                placement={placement}
                                save={save}
                                onSubmit={handleSubmit}
                                onEnd={() => setEnding(true)}
                                cancelTo={detailsPath}
                            />
                        ) : (
                            <EmptyState
                                icon={UserX}
                                title="Placement not found"
                                message="It is not on this contract. Check the link, or open the placement from the contract."
                                action={
                                    <Button variant="secondary" to={detailsPath}>
                                        Back to contract
                                    </Button>
                                }
                            />
                        )
                    }
                </ResourceView>
            </PageContent>
        </>
    );
}

function PlacementEdit({ contract, placement, save, onSubmit, onEnd, cancelTo }) {
    const contractEnded = contract.status === CONTRACT_STATUS.ENDED;
    const placementEnded = isEnded(placement, todayIso());
    const cEnd = contract.endDate;
    let endDateHint = cEnd
        ? `Leave empty to end with the contract (${formatDate(cEnd)}).`
        : 'Leave empty if the placement has no end date yet.';
    if (!placementEnded) endDateHint += ' To end the placement now, use End placement.';

    return (
        <>
            {contractEnded ? (
                <Alert title="This contract has ended">
                    You can still correct this placement within the contract dates. Ended contracts can't get new placements.
                </Alert>
            ) : (
                <Alert title="Changing the rate from a date?">{RATE_CHANGE_HINT}</Alert>
            )}
            <PlacementForm
                key={placement.id}
                contract={contract}
                initialValues={placementToForm(placement)}
                lockedEmployee={{ name: placement.employeeName, code: placement.employeeCode }}
                placementId={placement.id}
                toBody={placementFormToUpdateBody}
                endDateHint={endDateHint}
                describeError={describeError}
                save={save}
                onSubmit={onSubmit}
                submitLabel="Save"
                cancelTo={cancelTo}
                extraActions={
                    placementEnded ? null : (
                        <Button variant="secondary" icon={CircleStop} onClick={onEnd} disabled={save.running} className="w-full sm:w-auto">
                            End placement
                        </Button>
                    )
                }
            />
        </>
    );
}
