/**
 * One status as a 44 px chip (Day view). Selected: the status color; otherwise outlined.
 *   status    an entry of STATUSES ({ value, label, short, cell })
 *   selected, disabled, onClick(event)
 */
export default function StatusChip({ status, selected = false, disabled = false, onClick }) {
    return (
        <button
            type="button"
            aria-pressed={selected}
            aria-label={status.label}
            title={status.label}
            disabled={disabled}
            onClick={onClick}
            className={[
                'flex h-11 min-w-0 items-center justify-center rounded-md text-sm font-semibold transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500',
                'disabled:cursor-not-allowed disabled:opacity-40',
                selected ? status.cell : 'border border-line bg-surface text-ink hover:bg-canvas',
            ].join(' ')}
        >
            {status.short}
        </button>
    );
}

/** Small corner markers for a cell's sync state: an amber dot (pending) or a red "!" (failed). */
export function SyncMark({ sync }) {
    if (sync === 'pending') {
        return (
            <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-warning-500 ring-2 ring-surface"
            />
        );
    }
    if (sync === 'failed') {
        return (
            <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-danger-600 text-[10px] leading-none font-bold text-white ring-2 ring-surface"
            >
                !
            </span>
        );
    }
    return null;
}
