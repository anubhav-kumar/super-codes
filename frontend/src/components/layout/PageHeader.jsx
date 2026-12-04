import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { APP_NAME } from '../../config.js';
import SyncStatus from '../offline/SyncStatus.jsx';
import IconButton from '../ui/IconButton.jsx';

/**
 * The sticky header of every signed-in page (56 px).
 * Child screens pass `backTo` and get a back arrow. Top-level screens show the app name (linking to /)
 * on phones. The right side shows SyncStatus and the screen's `actions` (up to two on phones).
 */
export default function PageHeader({ title, subtitle, backTo, actions }) {
    return (
        <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85">
            <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-2 sm:px-4 lg:px-6">
                {backTo ? (
                    <IconButton icon={ArrowLeft} label="Back" to={backTo} />
                ) : (
                    <span className="w-2 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                    {!backTo && !subtitle && (
                        <Link to="/" className="block truncate text-xs font-semibold text-primary-600 lg:hidden">
                            {APP_NAME}
                        </Link>
                    )}
                    <h1 className="truncate text-base leading-tight font-semibold text-ink sm:text-lg">{title}</h1>
                    {subtitle && <p className="truncate text-xs text-ink-muted">{subtitle}</p>}
                </div>
                <SyncStatus />
                {actions && <div className="flex shrink-0 items-center gap-1 sm:gap-2">{actions}</div>}
            </div>
        </header>
    );
}
