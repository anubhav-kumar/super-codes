import { Navigate, useLocation } from 'react-router-dom';
import useSession from '../../hooks/useSession.js';

/** Route guard: without a session, go to /sign-in?next=<current path>. */
export default function RequireAuth({ children }) {
    const { signedIn } = useSession();
    const location = useLocation();
    if (!signedIn) {
        const next = `${location.pathname}${location.search}`;
        const to = next && next !== '/' ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in';
        return <Navigate to={to} replace />;
    }
    return children;
}
