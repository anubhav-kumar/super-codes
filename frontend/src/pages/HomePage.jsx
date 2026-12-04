import { ChevronRight } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getCurrentUser } from '../api/auth.js';
import { updateSessionUser } from '../auth/session.js';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import InstallButton from '../components/offline/InstallButton.jsx';
import { NAV_ITEMS } from '../navigation.js';
import useSession from '../hooks/useSession.js';
import { todayIso, weekdayLabel } from '../utils/format.js';

/** Home and Sign out are not tiles. Every other nav item is, so later pipelines show up here without edits. */
const NOT_TILES = ['/', '/sign-out'];

const firstName = (fullName) => (fullName || '').trim().split(/\s+/)[0] || '';

/**
 * Checks the stored token once (GET /auth/me). Home loads no data, so without this a revoked or
 * deactivated session would only be noticed on the next data screen. A 401 signs out (client.js);
 * other failures, including offline, are ignored. A changed name or email updates the session.
 */
function useSessionCheck() {
    useEffect(() => {
        const controller = new AbortController();
        getCurrentUser({ signal: controller.signal })
            .then(({ data }) => {
                if (data && data.id) updateSessionUser({ fullName: data.fullName, email: data.email });
            })
            .catch(() => {});
        return () => controller.abort();
    }, []);
}

/** Signed-in home (F-02, /): greeting, today's date, Install app and one tile per section. No data loading. */
export default function HomePage() {
    const { user } = useSession();
    useSessionCheck();

    const today = todayIso();
    const name = firstName(user && user.fullName);
    const tiles = NAV_ITEMS.filter((item) => !NOT_TILES.includes(item.to)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    return (
        <>
            <PageHeader title="Home" />
            <PageContent>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-2xl font-semibold tracking-tight text-ink">{name ? `Hello, ${name}` : 'Hello'}</h2>
                        <p className="mt-1 text-sm text-ink-muted">
                            {weekdayLabel(today)}, {today}
                        </p>
                    </div>
                    <InstallButton className="self-start sm:self-auto" />
                </div>

                {tiles.length > 0 && (
                    <nav aria-label="Sections" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                        {tiles.map((item) => {
                            const Icon = item.icon;
                            return (
                                <Link
                                    key={item.to}
                                    to={item.to}
                                    className="group flex min-h-24 flex-col justify-between rounded-lg border border-line bg-surface p-4 transition-colors hover:border-primary-500/40 hover:bg-primary-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500"
                                >
                                    {Icon && <Icon aria-hidden="true" className="h-6 w-6 text-primary-600" />}
                                    <span className="mt-3 flex items-center justify-between gap-2 text-sm font-semibold text-ink">
                                        {item.label}
                                        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-muted group-hover:text-primary-600" />
                                    </span>
                                </Link>
                            );
                        })}
                    </nav>
                )}
            </PageContent>
        </>
    );
}
