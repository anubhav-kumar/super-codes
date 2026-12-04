/** Small spinning ring. Inherits the text color. */
export default function Spinner({ className = 'h-5 w-5', label = 'Loading' }) {
    return (
        <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" role="status" aria-label={label}>
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4Z" />
        </svg>
    );
}

/** Centered spinner for the first app load and lazy page loading. */
export function PageSpinner() {
    return (
        <div className="flex min-h-[50dvh] items-center justify-center text-primary-600">
            <Spinner className="h-8 w-8" />
        </div>
    );
}
