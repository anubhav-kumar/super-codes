import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createClient } from '../api/clients.js';
import ClientForm, { emptyClientForm } from '../components/clients/ClientForm.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import useMutation from '../hooks/useMutation.js';
import useToast from '../hooks/useToast.js';

/** Add a client (F-13, /clients/new). Online only. The new client is Active; its details screen opens after saving. */
export default function ClientNewPage() {
    const navigate = useNavigate();
    const toast = useToast();
    const [initial] = useState(emptyClientForm);
    // One id per visit, so a retry after a lost response returns the client already created.
    const idRef = useRef(null);
    if (!idRef.current) idRef.current = crypto.randomUUID();

    const create = useMutation(createClient);

    async function handleSubmit(body) {
        const res = await create.run({ id: idRef.current, ...body });
        if (res.ok) {
            const id = (res.data && res.data.id) || idRef.current;
            toast.show('Client added');
            navigate(`/clients/${encodeURIComponent(id)}`, { replace: true });
        }
        return res;
    }

    return (
        <>
            <PageHeader title="Add client" backTo="/clients" />
            <PageContent narrow>
                <ClientForm
                    initial={initial}
                    mutation={create}
                    onSubmit={handleSubmit}
                    submitLabel="Add client"
                    cancelTo="/clients"
                />
            </PageContent>
        </>
    );
}
