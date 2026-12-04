import useServiceWorkerUpdate from '../../hooks/useServiceWorkerUpdate.js';

/** "A new version is available" prompt. Reload activates the waiting service worker. */
export default function UpdatePrompt() {
    const { needRefresh, applyUpdate, dismissUpdate } = useServiceWorkerUpdate();
    if (!needRefresh) return null;
    return (
        <div
            role="status"
            className="fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-2 rounded-lg border border-line bg-surface py-2 pr-2 pl-4 shadow-lg lg:bottom-6"
        >
            <p className="flex-1 text-sm text-ink">A new version is available.</p>
            <button
                type="button"
                onClick={dismissUpdate}
                className="h-11 rounded-md px-3 text-sm font-medium text-ink-muted hover:bg-canvas hover:text-ink"
            >
                Later
            </button>
            <button
                type="button"
                onClick={applyUpdate}
                className="h-11 rounded-md bg-primary-600 px-4 text-sm font-semibold text-white hover:bg-primary-700"
            >
                Reload
            </button>
        </div>
    );
}
