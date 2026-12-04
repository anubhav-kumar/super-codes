import { CloudOff, RefreshCw } from 'lucide-react';
import { STATUS_BY_VALUE, employeeLabel } from '../../utils/attendance.js';
import { formatDays } from '../../utils/billing.js';

// The status counts shown per placement, in sheet order (Weekly off marks are shown as a note when present).
const COUNTED = ['PRESENT', 'HALF_DAY', 'ABSENT', 'PAID_LEAVE', 'UNPAID_LEAVE', 'HOLIDAY'];
const UNMARKED_SHOWN = 4;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** "From 2026-12-10", "Until 2026-12-20" or "2026-12-10 to 2026-12-20" when the placement does not cover the month. */
function placementRange(placement, days) {
    const first = days[0];
    const last = days[days.length - 1];
    const from = placement.startDate && placement.startDate > first ? placement.startDate : null;
    const until = placement.endDate && placement.endDate < last ? placement.endDate : null;
    if (from && until) return `${from} to ${until}`;
    if (from) return `From ${from}`;
    if (until) return `Until ${until}`;
    return null;
}

/** Notes under a placement: unsynced changes, Weekly off marks on working days, work on weekly off days. */
function RowNotes({ row }) {
    const { summary, pending, failed } = row;
    const notes = [];
    if (pending > 0) {
        notes.push(
            <span key="pending" className="flex items-center gap-1 text-warning-700">
                <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                Includes {plural(pending, 'change', 'changes')} waiting to sync
            </span>
        );
    }
    if (failed > 0) {
        notes.push(
            <span key="failed" className="flex items-center gap-1 text-danger-700">
                <CloudOff aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                Includes {plural(failed, 'change', 'changes')} not saved
            </span>
        );
    }
    if (summary.counts.WEEKLY_OFF > 0) {
        notes.push(
            <span key="weekly-off" className="block">
                {plural(summary.counts.WEEKLY_OFF, 'day', 'days')} marked Weekly off on a working day: counted as working, not billable
            </span>
        );
    }
    if (summary.offDayWork > 0) {
        notes.push(
            <span key="off-work" className="block">{plural(summary.offDayWork, 'day', 'days')} worked on a weekly off day: not billed</span>
        );
    }
    if (notes.length === 0) return null;
    return <div className="mt-1 space-y-0.5 text-xs text-ink-muted">{notes}</div>;
}

/** The Unmarked working days of a placement as day links (open the Day view on that day). */
function UnmarkedDays({ dates, onOpenDay }) {
    if (dates.length === 0) return null;
    const shown = dates.slice(0, UNMARKED_SHOWN);
    const more = dates.length - shown.length;
    return (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
            <span>Unmarked:</span>
            {shown.map((d) => (
                <button
                    key={d}
                    type="button"
                    onClick={() => onOpenDay(d)}
                    className="min-h-6 font-medium text-primary-600 tabular-nums underline-offset-2 hover:underline"
                >
                    {d}
                </button>
            ))}
            {more > 0 && <span>+{more} more</span>}
        </p>
    );
}

function Stat({ label, value, tone = 'default' }) {
    const toneClass = tone === 'warning' ? 'bg-warning-50 text-warning-700' : tone === 'strong' ? 'bg-primary-50 text-ink' : 'bg-canvas text-ink';
    return (
        <div className={`rounded-md px-2 py-2 text-center ${toneClass}`}>
            <div className="text-lg font-semibold tabular-nums">{value}</div>
            <div className="text-xs text-ink-muted">{label}</div>
        </div>
    );
}

/** Phones: one card per placement. */
function SummaryCard({ row, days, onOpenDay }) {
    const { placement, summary } = row;
    const range = placementRange(placement, days);
    return (
        <li className="space-y-3 rounded-lg border border-line bg-surface p-4">
            <div className="min-w-0">
                <p className="truncate font-medium text-ink">{employeeLabel(placement)}</p>
                <p className="truncate text-sm text-ink-muted">
                    {[placement.role, placement.contractReference, range].filter(Boolean).join(' · ')}
                </p>
            </div>
            <div className="grid grid-cols-3 gap-2">
                <Stat label="Working days" value={summary.workingDays} />
                <Stat label="Billable days" value={formatDays(summary.billableDays)} tone="strong" />
                <Stat label="Unmarked" value={summary.unmarkedDays} tone={summary.unmarkedDays > 0 ? 'warning' : 'default'} />
            </div>
            <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
                {COUNTED.map((code) => (
                    <div key={code} className="flex min-w-0 items-center gap-1.5">
                        <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_BY_VALUE[code].dot}`} />
                        <dt className="truncate text-ink-muted">{STATUS_BY_VALUE[code].label}</dt>
                        <dd className="ml-auto font-medium text-ink tabular-nums">{summary.counts[code]}</dd>
                    </div>
                ))}
            </dl>
            <UnmarkedDays dates={summary.unmarkedDates} onOpenDay={onOpenDay} />
            <RowNotes row={row} />
        </li>
    );
}

const th = 'px-3 py-2 text-right text-xs font-medium whitespace-nowrap text-ink-muted';
const td = 'px-3 py-2 text-right tabular-nums text-ink';

/** md and up: one table row per placement. */
function SummaryTable({ rows, days, onOpenDay }) {
    return (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-sm">
                <thead className="border-b border-line bg-canvas">
                    <tr>
                        <th scope="col" className={`${th} text-left`}>
                            Employee
                        </th>
                        <th scope="col" className={th}>
                            Working days
                        </th>
                        {COUNTED.map((code) => (
                            <th key={code} scope="col" className={th}>
                                <span className="inline-flex items-center gap-1.5">
                                    <span aria-hidden="true" className={`h-2 w-2 rounded-full ${STATUS_BY_VALUE[code].dot}`} />
                                    {STATUS_BY_VALUE[code].label}
                                </span>
                            </th>
                        ))}
                        <th scope="col" className={th}>
                            Unmarked
                        </th>
                        <th scope="col" className={th}>
                            Billable days
                        </th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-line">
                    {rows.map((row) => {
                        const { placement, summary } = row;
                        const range = placementRange(placement, days);
                        return (
                            <tr key={placement.placementId} className="align-top">
                                <th scope="row" className="max-w-72 px-3 py-2 text-left font-normal">
                                    <span className="block truncate font-medium text-ink">{employeeLabel(placement)}</span>
                                    <span className="block truncate text-xs text-ink-muted">
                                        {[placement.role, placement.contractReference, range].filter(Boolean).join(' · ')}
                                    </span>
                                    <div className="mt-1">
                                        <UnmarkedDays dates={summary.unmarkedDates} onOpenDay={onOpenDay} />
                                    </div>
                                    <RowNotes row={row} />
                                </th>
                                <td className={td}>{summary.workingDays}</td>
                                {COUNTED.map((code) => (
                                    <td key={code} className={`${td} ${summary.counts[code] ? '' : 'text-ink-muted'}`}>
                                        {summary.counts[code]}
                                    </td>
                                ))}
                                <td className={`${td} ${summary.unmarkedDays > 0 ? 'font-semibold text-warning-700' : 'text-ink-muted'}`}>
                                    {summary.unmarkedDays}
                                </td>
                                <td className={`${td} font-semibold`}>{formatDays(summary.billableDays)}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

/**
 * Summary view (F-31): per placement on the sheet, the month's working days, status counts, Unmarked working days
 * and billable days, computed on the device by utils/billing.js from the merged view (unsynced changes count).
 * A card per placement on phones, a table on md and up. Tapping an Unmarked day opens the Day view on it.
 *   summary    sheetSummary() result ({ rows })
 *   days       the month's days
 *   onOpenDay(date)
 */
export default function AttendanceSummary({ summary, days, onOpenDay }) {
    return (
        <div className="space-y-3">
            <ul className="space-y-3 md:hidden">
                {summary.rows.map((row) => (
                    <SummaryCard key={row.placement.placementId} row={row} days={days} onOpenDay={onOpenDay} />
                ))}
            </ul>
            <div className="hidden md:block">
                <SummaryTable rows={summary.rows} days={days} onOpenDay={onOpenDay} />
            </div>
            <p className="text-xs text-ink-muted">
                Working days are the days on the placement that are not contract weekly off days or Holidays. Billable
                days are Present plus half of each Half day, on working days. Status counts cover working days; Holiday
                counts the Holidays that are not on a weekly off day. The invoice uses the same rules.
            </p>
        </div>
    );
}
