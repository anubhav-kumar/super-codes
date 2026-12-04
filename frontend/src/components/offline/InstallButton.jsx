import { Download } from 'lucide-react';
import useInstallPrompt from '../../hooks/useInstallPrompt.js';
import Button from '../ui/Button.jsx';

/** In-app "Install app" button. Hidden when not installable or already running standalone. */
export default function InstallButton({ className = '' }) {
    const { canInstall, promptInstall } = useInstallPrompt();
    if (!canInstall) return null;
    return (
        <Button variant="secondary" icon={Download} onClick={promptInstall} className={className}>
            Install app
        </Button>
    );
}
