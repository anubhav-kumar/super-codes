import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getClient } from '../api/clients.js';
import { createContract } from '../api/contracts.js';
import { CLIENT_STATUS } from '../components/clients/clientList.js';
import ContractForm, { emptyContractForm } from '../components/contracts/ContractForm.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import Alert from '../components/ui/Alert.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';

/**
 * New contract (F-21, /contracts/new, `?clientId=` preselects the client). Online only.
 * The new contract is Active; its details screen opens after saving.
 *
 * A preset client is loaded first (GET /clients/{id}, cached when its details were opened before) so the form starts
 * with its billing currency. An archived preset is not selected and a notice says so; an unknown one is ignored.
 */
export default function ContractNewPage() {
    const navigate = useNavigate();
    const toast = useToast();
    const [params] = useSearchParams();
    const presetId = params.get('clientId') || '';

    // One id per visit, so a retry after a lost response returns the contract already created.
    const idRef = useRef(null);
    if (!idRef.current) idRef.current = crypto.randomUUID();

    const presetResource = useResource(({ signal }) => getClient(presetId, { signal }), [presetId], {
        enabled: Boolean(presetId),
    });

    // The first settled answer for the preset, kept so a later reload never remounts the form.
    const [preset, setPreset] = useState(presetId ? null : { client: null });
    useEffect(() => {
        if (preset || presetResource.status === 'loading') return;
        setPreset({ client: presetResource.status === 'loaded' ? presetResource.data : null });
    }, [preset, presetResource.status, presetResource.data]);

    const create = useMutation(createContract);

    async function handleSubmit(body) {
        const res = await create.run({ id: idRef.current, ...body });
        if (res.ok) {
            const contract = res.data || null;
            const id = (contract && contract.id) || idRef.current;
            toast.show('Contract added');
            navigate(`/contracts/${encodeURIComponent(id)}`, { replace: true, state: { contract } });
        }
        return res;
    }

    const backTo = presetId ? `/clients/${encodeURIComponent(presetId)}` : '/contracts';
    const presetClient = preset && preset.client;
    const presetActive = Boolean(presetClient && presetClient.status === CLIENT_STATUS.ACTIVE);

    return (
        <>
            <PageHeader title="New contract" backTo={backTo} />
            <PageContent narrow>
                {!preset ? (
                    <Skeleton variant="detail" />
                ) : (
                    <>
                        {presetClient && !presetActive && (
                            <Alert tone="warning" title={`${presetClient.companyName} is archived`}>
                                Archived clients can't get new contracts. Choose an active client, or restore this one first.
                            </Alert>
                        )}
                        <ContractForm
                            initialValues={emptyContractForm({ clientId: presetActive ? presetClient.id : '' })}
                            initialClient={presetActive ? presetClient : null}
                            save={create}
                            onSubmit={handleSubmit}
                            submitLabel="Add contract"
                            cancelTo={backTo}
                        />
                    </>
                )}
            </PageContent>
        </>
    );
}
