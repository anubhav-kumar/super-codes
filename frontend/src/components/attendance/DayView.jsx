import { ChevronLeft, ChevronRight, StickyNote } from 'lucide-react';
import { memo } from 'react';
import {
    STATUSES,
    cellKey,
    employeeLabel,
    isInPlacement,
    isWeeklyOff,
    statusLabel,
    weekdayShort,
} from '../../utils/attendance.js';
import Button from '../ui/Button.jsx';
import StatusChip, { SyncMark } from './StatusChip.jsx';

/** "‹ 2026-12-04 Thu ›", limited to the month's days. */
function DateStepper({ date, days, onChange }) {
    const i = days.indexOf(date);
    const arrow =
        'inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-muted hover:bg-canvas hover:text-ink disabled:cursor-not-allowed disabled:opacity-40';
    return (
        <div className="flex items-center justify-between gap-1 rounded-lg border border-line bg-surface px-1">
            <button type="button" className={arrow} disabled={i <= 0} onClick={() => onChange(days[i - 1])} aria-label="Previous day">
                <ChevronLeft aria-hidden="true" className="h-5 w-5" />
            </button>
            <label className="relative flex flex-1 items-center justify-center gap-2 text-base font-semibold text-ink tabular-nums">
                <span>{date}</span>
                <span className="font-normal text-ink-muted">{weekdayShort(date)}</span>
                <input
                    type="date"
                    aria-label="Day"
                    value={date}
                    min={days[0]}
                    max={days[days.length - 1]}
                    onChange={(e) => e.target.value && days.includes(e.target.value) && onChange(e.target.value)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                />
            </label>
            <button
                type="button"
                className={arrow}
                disabled={i < 0 || i >= days.length - 1}
                onClick={() => onChange(days[i + 1])}
                aria-label="Next day"
            >
                <ChevronRight aria-hidden="true" className="h-5 w-5" />
            </button>
        </div>
    );
}

const DayRow = memo(function DayRow({ placement, date, cell, onMark, onOpen, onRetry, onDiscard }) {
    const status = cell ? cell.status : null;
    const impliedOff = !status && isWeeklyOff(placement, date);
    const sync = cell ? cell.sync : null;
    return (
        <li className="space-y-2 px-4 py-3">
            <button
                type="button"
                onClick={() => onOpen(placement, date)}
                className="relative flex w-full items-start gap-2 text-left"
                aria-label={`${placement.employeeName || 'Unknown employee'}: ${statusLabel(status)}. Open for a note or to clear.`}
            >
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink sm:text-base">{employeeLabel(placement)}</span>
                    <span className="block truncate text-sm text-ink-muted">
                        {[placement.role, impliedOff ? 'Weekly off (contract)' : statusLabel(status)].filter(Boolean).join(' · ')}
                    </span>
                    {cell && cell.note && (
                        <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-ink-muted">
                            <StickyNote aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{cell.note}</span>
                        </span>
                    )}
                </span>
                {sync === 'pending' && <span className="shrink-0 text-xs font-medium text-warning-700">Waiting to sync</span>}
                {sync === 'failed' && <span className="shrink-0 text-xs font-medium text-danger-700">Not saved</span>}
            </button>
            <div className="grid grid-cols-7 gap-1 sm:max-w-md sm:gap-1.5">
                {STATUSES.map((s) => (
                    <span key={s.value} className="relative">
                        <StatusChip
                            status={s}
                            selected={status === s.value}
                            onClick={() => status !== s.value && onMark(placement, date, s.value, cell ? cell.note : null)}
                        />
                        {status === s.value && <SyncMark sync={sync} />}
                    </span>
                ))}
            </div>
            {sync === 'failed' && (
                <div className="flex flex-wrap items-center gap-2 text-sm text-danger-700">
                    <span className="min-w-0 flex-1">Not saved: {cell.error || 'Unknown error'}</span>
                    <Button size="sm" variant="secondary" onClick={() => onRetry(cell.itemId)}>
                        Retry
                    </Button>
                    <Button size="sm" variant="ghost" className="text-danger-700 hover:bg-danger-50" onClick={() => onDiscard(cell.itemId)}>
                        Discard
                    </Button>
                </div>
            )}
        </li>
    );
});

/**
 * Day view (phone default, F-28): a date stepper and one row per placement active that day with seven status
 * chips. Tapping a chip sets that status at once; tapping the name opens the cell sheet (note, Clear).
 * Placements not active that day are listed at the end, disabled.
 */
export default function DayView({ placements, days, date, onDateChange, cells, onMark, onOpen, onRetry, onDiscard }) {
    const active = placements.filter((p) => isInPlacement(p, date));
    const inactive = placements.filter((p) => !isInPlacement(p, date));
    return (
        <div className="space-y-3">
            <DateStepper date={date} days={days} onChange={onDateChange} />
            {active.length === 0 ? (
                <p className="rounded-lg border border-dashed border-line bg-surface px-4 py-6 text-center text-sm text-ink-muted">
                    No one is on a placement with this client on {date}.
                </p>
            ) : (
                <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                    {active.map((p) => (
                        <DayRow
                            key={p.placementId}
                            placement={p}
                            date={date}
                            cell={cells.get(cellKey(p.placementId, date))}
                            onMark={onMark}
                            onOpen={onOpen}
                            onRetry={onRetry}
                            onDiscard={onDiscard}
                        />
                    ))}
                </ul>
            )}
            {inactive.length > 0 && (
                <ul className="divide-y divide-line rounded-lg border border-line bg-surface" aria-label="Not on a placement this day">
                    {inactive.map((p) => (
                        <li key={p.placementId} className="px-4 py-3 opacity-60">
                            <p className="truncate text-sm font-medium text-ink">{employeeLabel(p)}</p>
                            <p className="truncate text-sm text-ink-muted">Not on this placement on this day</p>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
