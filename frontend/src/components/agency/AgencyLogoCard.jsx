import { requestLogoUpload, setAgencyLogo } from '../../api/agency.js';
import useToast from '../../hooks/useToast.js';
import FileUploadField from '../files/FileUploadField.jsx';
import Card from '../ui/Card.jsx';

/**
 * Agency logo (F-07): upload, replace or remove the logo shown on invoices.
 * Upload and Replace are a new upload (POST /agency/logo-uploads + S3 PUT), then PUT /agency/logo with
 * the new key. Remove is PUT /agency/logo with null. Each change is saved at once and the updated
 * profile goes to `onChange`. Enabled only once the profile is saved. Online only (FileUploadField).
 * The preview uses FileImage (CORS mode), which the P-09 PDF relies on.
 */
export default function AgencyLogoCard({ profile, onChange }) {
    const toast = useToast();

    const saveLogo = async (key) => {
        const res = await setAgencyLogo(key);
        onChange(res.data);
    };

    return (
        <Card title="Logo">
            <FileUploadField
                url={profile.logoUrl}
                alt="Agency logo"
                itemLabel="Logo"
                requestUpload={requestLogoUpload}
                onUploaded={async ({ key }) => {
                    await saveLogo(key);
                    toast.show('Logo updated');
                }}
                onRemove={async () => {
                    await saveLogo(null);
                    toast.show('Logo removed');
                }}
                removeTitle="Remove the logo?"
                removeMessage="New invoices won't show a logo. Issued invoices keep theirs."
                disabled={!profile.saved}
                disabledReason="Save the agency details first, then add your logo."
            />
        </Card>
    );
}
