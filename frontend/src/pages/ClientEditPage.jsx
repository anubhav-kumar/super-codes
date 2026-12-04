import { useNavigate, useParams } from 'react-router-dom';
import { getClient, updateClient } from '../api/clients.js';
import ClientForm, { clientToForm } from '../components/clients/ClientForm.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Button from '../components/ui/Button.jsx';
import Skeleton from '../components/ui/Skeleton.jsx';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import useToast from '../hooks/useToast.js';

/**
 * Edit a client (F-16, /clients/:clientId/edit). Online only. Loads the client, fills the shared ClientForm,
 * and saves with a full replace (PUT /clients/{clientId}); cleared optional fields are removed. Opened offline,
 * it shows the cached client with Save disabled. After saving: back to the details screen with "Saved".
 */
export default function ClientEditPage() {
    const { clientId } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const resource = useResource(({ signal }) => getClient(clientId, { signal }), [clientId]);
    const client = resource.status === 'loaded' ? resource.data : null;
    const detailsPath = `/clients/${encodeURIComponent(clientId)}`;

    const save = useMutation((body) => updateClient(clientId, body));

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
            <PageHeader title="Edit client" subtitle={client ? client.companyName : undefined} backTo={detailsPath} />
            <PageContent narrow>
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
                    {(data) => (
                        <ClientForm
                            key={data.id}
                            initial={clientToForm(data)}
                            mutation={save}
                            onSubmit={handleSubmit}
                            submitLabel="Save"
                            cancelTo={detailsPath}
                        />
                    )}
                </ResourceView>
            </PageContent>
        </>
    );
}
