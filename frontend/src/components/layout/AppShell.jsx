import { MoreHorizontal } from 'lucide-react';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { APP_NAME } from '../../config.js';
import useSession from '../../hooks/useSession.js';
import { NAV_ITEMS } from '../../navigation.js';
import ErrorBoundary from '../state/ErrorBoundary.jsx';
import Sheet from '../ui/Sheet.jsx';
import { PageSpinner } from '../ui/Spinner.jsx';

const SIGN_OUT_PATH = '/sign-out';
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const isActive = (pathname, to) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`));

function SidebarLink({ item }) {
    const Icon = item.icon;
    return (
        <NavLink
            to={item.to}
            end={item.to === '/'}
            className={({ isActive: active }) =>
                `flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors ${
                    active ? 'bg-primary-50 text-primary-700' : 'text-ink-muted hover:bg-canvas hover:text-ink'
                }`
            }
        >
            {Icon && <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />}
            {item.label}
        </NavLink>
    );
}

function BottomTab({ to, label, icon: Icon, active, onClick }) {
    const cls = `flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
        active ? 'text-primary-600' : 'text-ink-muted'
    }`;
    const content = (
        <>
            {Icon && <Icon aria-hidden="true" className="h-6 w-6" />}
            <span className="max-w-full truncate px-1">{label}</span>
        </>
    );
    if (onClick) {
        return (
            <button type="button" onClick={onClick} className={cls} aria-haspopup="dialog">
                {content}
            </button>
        );
    }
    return (
        <NavLink to={to} end={to === '/'} className={cls} aria-current={active ? 'page' : undefined}>
            {content}
        </NavLink>
    );
}

/**
 * Signed-in layout: left sidebar from lg, bottom bar + More sheet on phones, the page in Suspense.
 * Each page renders its own PageHeader. Scrolls to the top on route change.
 */
export default function AppShell() {
    const { user } = useSession();
    const { pathname } = useLocation();
    const [moreOpen, setMoreOpen] = useState(false);

    const items = useMemo(() => [...NAV_ITEMS].sort(byOrder), []);
    const sidebarItems = items.filter((i) => i.to !== SIGN_OUT_PATH);
    const signOutItem = items.find((i) => i.to === SIGN_OUT_PATH);
    const barItems = items.filter((i) => i.mobile === 'bar');
    const moreItems = items.filter((i) => i.mobile === 'more');
    const moreActive = moreItems.some((i) => isActive(pathname, i.to));

    useEffect(() => {
        window.scrollTo(0, 0);
        setMoreOpen(false);
    }, [pathname]);

    return (
        <div className="lg:flex">
            <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh">
                <NavLink to="/" className="flex h-14 items-center border-b border-line px-5 text-base font-bold tracking-tight text-primary-600">
                    {APP_NAME}
                </NavLink>
                <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto p-3">
                    {sidebarItems.map((item) => (
                        <SidebarLink key={item.to} item={item} />
                    ))}
                </nav>
                <div className="space-y-1 border-t border-line p-3">
                    {user && (
                        <div className="px-3 py-2">
                            <p className="truncate text-sm font-medium text-ink">{user.fullName}</p>
                            <p className="truncate text-xs text-ink-muted">{user.email}</p>
                        </div>
                    )}
                    {signOutItem && <SidebarLink item={signOutItem} />}
                </div>
            </aside>

            <div className="min-w-0 flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
                <ErrorBoundary title="This screen could not be shown.">
                    <Suspense fallback={<PageSpinner />}>
                        <Outlet />
                    </Suspense>
                </ErrorBoundary>
            </div>

            <nav
                aria-label="Main"
                className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(4rem+env(safe-area-inset-bottom))] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
            >
                {barItems.map((item) => (
                    <BottomTab key={item.to} to={item.to} label={item.label} icon={item.icon} active={isActive(pathname, item.to)} />
                ))}
                <BottomTab label="More" icon={MoreHorizontal} active={moreActive || moreOpen} onClick={() => setMoreOpen(true)} />
            </nav>

            <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
                {moreItems.length === 0 ? (
                    <p className="text-sm text-ink-muted">Nothing here yet.</p>
                ) : (
                    <nav aria-label="More" className="space-y-1">
                        {moreItems.map((item) => (
                            <SidebarLink key={item.to} item={item} />
                        ))}
                    </nav>
                )}
                {user && (
                    <p className="mt-4 border-t border-line pt-3 text-xs text-ink-muted">
                        Signed in as <span className="font-medium text-ink">{user.fullName}</span>
                    </p>
                )}
            </Sheet>
        </div>
    );
}
