import { memo } from 'react';
import {
    IMPLIED_OFF_CELL,
    OUTSIDE_CELL,
    STATUS_BY_VALUE,
    UNMARKED_CELL,
    cellKey,
    dayNumber,
    isInPlacement,
    isWeeklyOff,
    statusLabel,
    weekdayInitial,
    weekdayShort,
} from '../../utils/attendance.js';
import { SyncMark } from './StatusChip.jsx';

const NAME_COL = 'sticky left-0 z-10 w-28 min-w-28 max-w-28 border-r border-line bg-surface lg:w-44 lg:min-w-44 lg:max-w-44';

/** One placement's row. Re-renders only when its `sig` (every cell's status, note and sync state) changes. */
const GridRow = memo(
    function GridRow({ placement, days, cells, today, onOpen, onRowMenu }) {
        const name = placement.employeeName || 'Unknown employee';
        const nameText = (
            <>
                <span className="block truncate text-sm font-medium text-ink">{name}</span>
                <span className="block truncate text-xs text-ink-muted">
                    {[placement.employeeCode, placement.role].filter(Boolean).join(' · ')}
                </span>
            </>
        );
        return (
            <tr>
                <th scope="row" className={`${NAME_COL} p-0 text-left align-middle font-normal`}>
                    {onRowMenu ? (
                        <button
                            type="button"
                            onClick={() => onRowMenu(placement)}
                            aria-haspopup="dialog"
                            aria-label={`${name}: row actions`}
                            className="block w-full min-w-0 px-2 py-1 text-left hover:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500"
                        >
                            {nameText}
                        </button>
                    ) : (
                        <div className="px-2 py-1">{nameText}</div>
                    )}
                </th>
                {days.map((date) => {
                    const label = `${name}, ${date} ${weekdayShort(date)}`;
                    if (!isInPlacement(placement, date)) {
                        return (
                            <td key={date} className="p-0.5">
                                <div className={`h-9 w-9 rounded-sm ${OUTSIDE_CELL}`} title={`${label}: not on this placement`} />
                            </td>
                        );
                    }
                    const cell = cells[date];
                    const status = cell ? cell.status : null;
                    const def = status ? STATUS_BY_VALUE[status] : null;
                    let cls = UNMARKED_CELL;
                    let text = '–';
                    if (def) {
                        cls = def.cell;
                        text = def.short;
                    } else if (status) {
                        cls = 'bg-line text-ink';
                        text = '?';
                    } else if (isWeeklyOff(placement, date)) {
                        cls = IMPLIED_OFF_CELL;
                        text = 'Off';
                    }
                    const sync = cell ? cell.sync : null;
                    return (
                        <td key={date} className={`p-0.5 ${date === today ? 'bg-primary-50' : ''}`}>
                            <button
                                type="button"
                                onClick={() => onOpen(placement, date)}
                                aria-label={`${label}: ${status ? statusLabel(status) : text === 'Off' ? 'Weekly off' : 'Unmarked'}${sync === 'pending' ? ', waiting to sync' : sync === 'failed' ? ', not saved' : ''}`}
                                className={[
                                    'relative flex h-9 w-9 items-center justify-center rounded-sm text-xs font-semibold',
                                    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary-500',
                                    sync === 'failed' ? 'ring-2 ring-danger-600' : '',
                                    cls,
                                ].join(' ')}
                            >
                                {text}
                                {cell && cell.note && (
                                    <span aria-hidden="true" className="absolute bottom-0.5 left-0.5 h-1 w-1 rounded-full bg-current opacity-70" />
                                )}
                                <SyncMark sync={sync} />
                            </button>
                        </td>
                    );
                })}
            </tr>
        );
    },
    (a, b) =>
        a.sig === b.sig &&
        a.placement === b.placement &&
        a.days === b.days &&
        a.today === b.today &&
        a.onOpen === b.onOpen &&
        a.onRowMenu === b.onRowMenu
);

/**
 * Month view (lg default, F-28): a grid with a sticky first column (name and code; 112 px on phones, 176 px on lg)
 * and one 36 px column per day. It scrolls sideways on phones. Tapping a cell opens the cell sheet.
 * Days outside a placement's dates are hatched and cannot be tapped. Tapping a name opens the row menu
 * (`onRowMenu(placement)`, F-29 "Mark remaining as Present for <name>"). Tapping a day header opens the day menu
 * (`onDayMenu(date)`, F-30 "Mark as holiday for all").
 */
export default function MonthGrid({ placements, days, cells, today, onOpen, onRowMenu, onDayMenu }) {
    return (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="border-separate border-spacing-0 text-center">
                <thead>
                    <tr>
                        <th scope="col" className={`${NAME_COL} px-2 py-1 text-left text-xs font-medium text-ink-muted`}>
                            Employee
                        </th>
                        {days.map((date) => {
                            const head = (
                                <>
                                    <span className="block text-ink">{dayNumber(date)}</span>
                                    <span className="block" title={weekdayShort(date)}>
                                        {weekdayInitial(date)}
                                    </span>
                                </>
                            );
                            return (
                                <th
                                    key={date}
                                    scope="col"
                                    className={`w-10 min-w-10 p-0 text-xs font-medium tabular-nums ${date === today ? 'bg-primary-50 text-primary-700' : 'text-ink-muted'}`}
                                >
                                    {onDayMenu ? (
                                        <button
                                            type="button"
                                            onClick={() => onDayMenu(date)}
                                            aria-haspopup="dialog"
                                            aria-label={`${date} ${weekdayShort(date)}: day actions`}
                                            className="block min-h-11 w-full px-0 py-1 hover:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-500"
                                        >
                                            {head}
                                        </button>
                                    ) : (
                                        <div className="px-0 py-1">{head}</div>
                                    )}
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {placements.map((p) => {
                        const rowCells = {};
                        const sig = [];
                        for (const date of days) {
                            const cell = cells.get(cellKey(p.placementId, date));
                            if (cell) {
                                rowCells[date] = cell;
                                sig.push(`${date}:${cell.status || ''}:${cell.sync}:${cell.note ? 1 : 0}`);
                            }
                        }
                        return (
                            <GridRow
                                key={p.placementId}
                                placement={p}
                                days={days}
                                cells={rowCells}
                                sig={sig.join(',')}
                                today={today}
                                onOpen={onOpen}
                                onRowMenu={onRowMenu}
                            />
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
