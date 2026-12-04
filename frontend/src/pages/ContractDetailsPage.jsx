import { FileText } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';

/**
 * PLACEHOLDER added by F-21 so the post-create redirect has a screen. F-23 replaces this file with the real
 * contract details screen (GET /contracts/{contractId}). It shows only what F-21 passed in the navigation state.
 */
export default function ContractDetailsPage() {
    const location = useLocation();
    const contract = (location.state && location.state.contract) || null;

    return (
        <>
            <PageHeader
                title={contract ? contract.reference : 'Contract'}
                subtitle={contract ? contract.clientName : undefined}
                backTo="/contracts"
            />
            <PageContent>
                <EmptyState
                    icon={FileText}
                    title="Contract details are coming soon"
                    message="The contract is saved. Its full details will show here."
                    action={
                        contract && contract.clientId ? (
                            <Button variant="secondary" to={`/clients/${encodeURIComponent(contract.clientId)}`}>
                                Back to client
                            </Button>
                        ) : null
                    }
                />
            </PageContent>
        </>
    );
}
