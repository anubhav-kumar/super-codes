import HealthIndicator from '../components/HealthIndicator.jsx';
import InstallButton from '../components/offline/InstallButton.jsx';
import { APP_NAME } from '../config.js';
import useHealth from '../hooks/useHealth.js';

/** Coming soon page (public until P-01 replaces it with the signed-in home page). */
export default function HomePage() {
    const health = useHealth();

    return (
        <main className="relative isolate flex min-h-dvh flex-col overflow-hidden px-6">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
                <div className="absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-primary-100 blur-3xl" />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(15,23,42,0.06)_1px,transparent_1px)] bg-size-[24px_24px]" />
            </div>

            <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center py-16 text-center">
                <span className="mb-6 inline-flex items-center rounded-sm bg-primary-50 px-3 py-1 text-xs font-semibold tracking-widest text-primary-700 uppercase ring-1 ring-primary-500/20">
                    Coming soon
                </span>
                <h1 className="text-4xl font-bold tracking-tight text-ink sm:text-5xl">{APP_NAME}</h1>
                <p className="mt-5 max-w-md text-base text-ink-muted sm:text-lg">
                    We are building something new. Check back soon.
                </p>

                <div className="mt-10 flex flex-col items-center gap-4">
                    <HealthIndicator status={health.status} serverTimestamp={health.serverTimestamp} onRetry={health.refresh} />
                    <InstallButton />
                </div>
            </div>

            <footer className="pb-6 text-center text-xs text-ink-muted">
                © {new Date().getFullYear()} {APP_NAME}
            </footer>
        </main>
    );
}
