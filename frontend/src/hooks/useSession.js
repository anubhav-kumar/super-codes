import { useSyncExternalStore } from 'react';
import { getSession, subscribeSession } from '../auth/session.js';

/** { session, user, signedIn }. Re-renders on sign-in, sign-out and expiry handling. */
export default function useSession() {
    const session = useSyncExternalStore(subscribeSession, getSession, getSession);
    return { session, user: session ? session.user : null, signedIn: Boolean(session) };
}
