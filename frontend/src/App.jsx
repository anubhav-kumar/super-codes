import { Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import RequireAuth from './components/auth/RequireAuth.jsx';
import AppShell from './components/layout/AppShell.jsx';
import OfflineBanner from './components/offline/OfflineBanner.jsx';
import UpdatePrompt from './components/offline/UpdatePrompt.jsx';
import { PageSpinner } from './components/ui/Spinner.jsx';
import ToastHost from './components/ui/Toast.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import { ROUTES } from './routes.jsx';

const publicRoutes = ROUTES.filter((r) => r.public);
const protectedRoutes = ROUTES.filter((r) => !r.public);

/**
 * Routes come from src/routes.jsx. Public routes render bare (their pages wrap themselves in
 * AuthLayout). Protected routes sit under one layout route: RequireAuth + AppShell.
 */
export default function App() {
    return (
        <div className="safe-area min-h-dvh bg-canvas font-sans text-ink">
            <OfflineBanner />
            <Suspense fallback={<PageSpinner />}>
                <Routes>
                    {publicRoutes.map(({ path, Page }) => (
                        <Route key={path} path={path} element={<Page />} />
                    ))}
                    <Route
                        element={
                            <RequireAuth>
                                <AppShell />
                            </RequireAuth>
                        }
                    >
                        {protectedRoutes.map(({ path, Page }) => (
                            <Route key={path} path={path} element={<Page />} />
                        ))}
                    </Route>
                    <Route path="*" element={<NotFoundPage />} />
                </Routes>
            </Suspense>
            <ToastHost />
            <UpdatePrompt />
        </div>
    );
}
