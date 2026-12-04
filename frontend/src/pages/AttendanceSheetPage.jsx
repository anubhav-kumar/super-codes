import { CalendarCheck, CalendarDays, CalendarX2, EllipsisVertical, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import AttendanceSummary from '../components/attendance/AttendanceSummary.jsx';
import BulkPresentSheet from '../components/attendance/BulkPresentSheet.jsx';
import CellSheet from '../components/attendance/CellSheet.jsx';
import DayView from '../components/attendance/DayView.jsx';
import HolidaySheet from '../components/attendance/HolidaySheet.jsx';
import MonthGrid from '../components/attendance/MonthGrid.jsx';
import SheetMenu from '../components/attendance/SheetMenu.jsx';
import SyncLine from '../components/attendance/SyncLine.jsx';
import ClientSelect from '../components/clients/ClientSelect.jsx';
import MonthPicker from '../components/form/MonthPicker.jsx';
import SegmentedControl from '../components/form/SegmentedControl.jsx';
import PageContent from '../components/layout/PageContent.jsx';
import PageHeader from '../components/layout/PageHeader.jsx';
import ResourceView from '../components/state/ResourceView.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import IconButton from '../components/ui/IconButton.jsx';
import useAttendanceSheet from '../hooks/useAttendanceSheet.js';
import useOnlineStatus from '../hooks/useOnlineStatus.js';
import useToast from '../hooks/useToast.js';
import {
    cellKey,
    isInPlacement,
    isMonth,
    markRotateHintSeen,
    rotateHintSeen,
    setRecentClientId,
    sheetSummary,
    weekdayShort,
} from '../utils/attendance.js';
import { currentMonth, monthDays, todayIso } from '../utils/format.js';

// Day and Month views (F-28) and the Summary view (F-31).
const VIEWS = [
    { value: 'day', label: 'Day' },
    { value: 'month', label: 'Month' },
    { value: 'summary', label: 'Summary' },
];

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** The toast after a "Mark remaining as Present" request synced (F-29). ALREADY_MARKED skips are normal. */
function fillSyncedMessage({ written, skipped }) {
    if (written === null) return { message: 'Remaining days marked Present.', tone: 'success' };
    const parts = [];
    if (skipped.ALREADY_MARKED) parts.push(`${skipped.ALREADY_MARKED} already marked`);
    if (skipped.OUTSIDE_PLACEMENT) parts.push(`${skipped.OUTSIDE_PLACEMENT} outside the placement dates`);
    if (skipped.PLACEMENT_NOT_FOUND) parts.push(`${skipped.PLACEMENT_NOT_FOUND} for a removed placement`);
    const head = `${plural(written, 'day', 'days')} marked Present.`;
    const unusual = skipped.OUTSIDE_PLACEMENT || skipped.PLACEMENT_NOT_FOUND;
    return { message: parts.length ? `${head} Left as they were: ${parts.join(', ')}.` : head, tone: unusual ? 'info' : 'success' };
}

/** The toast after a "Mark as holiday for all" request synced (F-30). Skipped placements were not marked. */
function holidaySyncedMessage({ date, written, skipped }) {
    const on = date ? ` on ${date}` : '';
    if (written === null) return { message: `Holiday marked${on}.`, tone: 'success' };
    const parts = [];
    if (skipped.OUTSIDE_PLACEMENT) parts.push(`${skipped.OUTSIDE_PLACEMENT} outside the placement dates`);
    if (skipped.PLACEMENT_NOT_FOUND) parts.push(`${skipped.PLACEMENT_NOT_FOUND} for a removed placement`);
    const head = `Holiday marked for ${plural(written, 'employee', 'employees')}${on}.`;
    return parts.length ? { message: `${head} Not marked: ${parts.join(', ')}.`, tone: 'info' } : { message: head, tone: 'success' };
}

/** "3 of them are after today." / "All of them are after today." / "It is after today." */
function aheadText(ahead, total) {
    if (ahead === total) return total === 1 ? 'It is after today.' : 'All of them are after today.';
    return `${ahead} of them ${ahead === 1 ? 'is' : 'are'} after today.`;
}

/**
 * The Unmarked warning (F-31), shown in every view while any working day of the month is Unmarked:
 * "18 working days are unmarked for 3 employees." with "Show" (opens Summary) when not in Summary.
 */
function UnmarkedWarning({ summary, today, onShow }) {
    const { unmarkedDays, unmarkedEmployees, rows } = summary;
    if (unmarkedDays === 0) return null;
    const ahead = rows.reduce((n, r) => n + r.summary.unmarkedDates.filter((d) => d > today).length, 0);
    const verb = unmarkedDays === 1 ? 'is' : 'are';
    return (
        <Alert
            tone="warning"
            title={`${plural(unmarkedDays, 'working day', 'working days')} ${verb} unmarked for ${plural(unmarkedEmployees, 'employee', 'employees')}.`}
            action={
                onShow && (
                    <Button size="sm" variant="ghost" onClick={onShow}>
                        Show
                    </Button>
                )
            }
        >
            {ahead > 0 && `${aheadText(ahead, unmarkedDays)} `}
            Unmarked days are not billed. Mark them before generating the invoice.
        </Alert>
    );
}

const isLargeScreen = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1024px)').matches;

/** Loading state shaped like the sheet: a few rows of day cells. */
function SheetSkeleton() {
    return (
        <div aria-busy="true" aria-label="Loading" className="space-y-2 overflow-hidden rounded-lg border border-line bg-surface p-3">
            {Array.from({ length: 5 }, (_, r) => (
                <div key={r} className="flex items-center gap-1">
                    <div className="mr-2 h-8 w-24 shrink-0 animate-pulse rounded-sm bg-line lg:w-40" />
                    {Array.from({ length: 14 }, (_, c) => (
                        <div key={c} className="h-9 w-9 shrink-0 animate-pulse rounded-sm bg-line/70" />
                    ))}
                </div>
            ))}
        </div>
    );
}

/**
 * Attendance sheet (F-28, /attendance/:clientId/:month?view=day|month&date=YYYY-MM-DD).
 * Shows every placement of the client active in the month and every day of the month. Days outside a placement's
 * dates cannot be marked; contract weekly off days with no entry show as "Off"; days with no entry are Unmarked.
 * Read + write offline: every change goes through the outbox (useAttendanceSheet) and shows as pending until it
 * syncs; the last loaded sheet is read from the service worker cache offline.
 * Phones open in Day view (one row per placement, seven status chips); lg opens in Month view (sticky-name grid).
 * F-29: the sheet menu (⋯) and the grid row menu open "Mark remaining as Present" (BulkPresentSheet), which goes
 * through the outbox like single-day marking.
 * F-30: "Mark as holiday for all" in the sheet menu (date defaults to the Day view's date) and in the Month view day
 * header menu opens HolidaySheet: one OVERWRITE batch through the outbox, with a confirm when it replaces a status.
 * F-31: the Summary view (AttendanceSummary: per placement working days, status counts, Unmarked working days and
 * billable days from utils/billing.js on the merged view) and the Unmarked warning above every view.
 */
export default function AttendanceSheetPage() {
    const { clientId, month: monthParam } = useParams();
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const toast = useToast();
    const { online } = useOnlineStatus();
    const validMonth = isMonth(monthParam);
    const month = validMonth ? monthParam : currentMonth();

    const onBatchSynced = useCallback(
        (report) => {
            const { message, tone } = report.op === 'holiday' ? holidaySyncedMessage(report) : fillSyncedMessage(report);
            toast.show(message, { tone, duration: 5000 });
        },
        [toast]
    );
    const { resource, sheet, cells, pendingCount, failed, mark, fillPresent, markHoliday, retry, discard } =
        useAttendanceSheet(clientId, month, { enabled: validMonth, onBatchSynced });

    const [large] = useState(isLargeScreen);
    const view = VIEWS.some((v) => v.value === params.get('view')) ? params.get('view') : large ? 'month' : 'day';
    const days = useMemo(() => monthDays(month), [month]);
    const today = todayIso();
    const date = days.includes(params.get('date')) ? params.get('date') : days.includes(today) ? today : days[0];

    const [target, setTarget] = useState(null);
    // null, or { placement } (row menu) / { day } (day header menu) / {} (sheet menu)
    const [menu, setMenu] = useState(null);
    const [bulkScope, setBulkScope] = useState(null); // null (closed), 'all' or a placementId
    const [holidayDate, setHolidayDate] = useState(null); // null (closed) or the day to start with
    const [showRotate] = useState(() => !large && !rotateHintSeen());
    const [rotateDismissed, setRotateDismissed] = useState(false);
    const rotateVisible = showRotate && !rotateDismissed && view === 'month';

    useEffect(() => {
        if (clientId) setRecentClientId(clientId);
    }, [clientId]);
    useEffect(() => {
        if (rotateVisible) markRotateHintSeen();
    }, [rotateVisible]);
    // A cell sheet, menu or bulk sheet belongs to one month and client.
    useEffect(() => {
        setTarget(null);
        setMenu(null);
        setBulkScope(null);
        setHolidayDate(null);
    }, [clientId, month]);

    const setParam = (key, value) =>
        setParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                if (value) next.set(key, value);
                else next.delete(key);
                return next;
            },
            { replace: true }
        );

    const goTo = (nextClientId, nextMonth) => {
        const keep = params.get('view') ? `?view=${params.get('view')}` : '';
        navigate(`/attendance/${encodeURIComponent(nextClientId)}/${nextMonth}${keep}`);
    };

    const placements = useMemo(() => (sheet && Array.isArray(sheet.placements) ? sheet.placements : []), [sheet]);
    const names = useMemo(
        () => new Map(placements.map((p) => [p.placementId, p.employeeName || 'Unknown employee'])),
        [placements]
    );
    // F-31: the month's billing figures per placement, from the merged view (unsynced changes count).
    const summary = useMemo(() => sheetSummary({ placements, month, days, cells }), [placements, month, days, cells]);
    const openDay = useCallback(
        (d) =>
            setParams(
                (prev) => {
                    const next = new URLSearchParams(prev);
                    next.set('view', 'day');
                    next.set('date', d);
                    return next;
                },
                { replace: true }
            ),
        [setParams]
    );

    const save = useCallback(
        async (cell) => {
            try {
                await mark(cell);
            } catch {
                toast.show('Could not keep the change on this device. Try again.', { tone: 'danger' });
            }
        },
        [mark, toast]
    );

    const onMark = useCallback(
        (placement, day, status, note) => save({ placementId: placement.placementId, date: day, status, note }),
        [save]
    );
    const onOpen = useCallback((placement, day) => {
        if (isInPlacement(placement, day)) setTarget({ placement, date: day });
    }, []);
    const onRowMenu = useCallback((placement) => setMenu({ placement }), []);
    const onDayMenu = useCallback((day) => setMenu({ day }), []);

    const applyFill = useCallback(
        async (fillCells) => {
            try {
                const n = await fillPresent(fillCells);
                setBulkScope(null);
                if (!online) toast.show(`${plural(n, 'day', 'days')} marked Present on this device. They sync when you are back online.`, { tone: 'info' });
            } catch {
                toast.show('Could not keep the change on this device. Try again.', { tone: 'danger' });
            }
        },
        [fillPresent, online, toast]
    );

    const applyHoliday = useCallback(
        async (holiday) => {
            try {
                const n = await markHoliday(holiday);
                setHolidayDate(null);
                if (!online) {
                    toast.show(
                        `Holiday on ${holiday.date} marked for ${plural(n, 'employee', 'employees')} on this device. It syncs when you are back online.`,
                        { tone: 'info' }
                    );
                }
            } catch {
                toast.show('Could not keep the change on this device. Try again.', { tone: 'danger' });
            }
        },
        [markHoliday, online, toast]
    );

    if (!validMonth) {
        return <Navigate to={`/attendance/${encodeURIComponent(clientId)}/${currentMonth()}`} replace />;
    }

    const targetCell = target ? cells.get(cellKey(target.placement.placementId, target.date)) : undefined;
    const title = (sheet && sheet.clientName) || 'Attendance';
    const canAct = resource.status === 'loaded' && placements.length > 0;
    const menuPlacement = menu && menu.placement;
    const menuDay = menu && menu.day;

    const holidayAction = (day, label) => ({
        key: 'holiday',
        icon: CalendarDays,
        label,
        description: 'Every employee on a placement that day gets Holiday. You confirm first if anyone has another status.',
        onSelect: () => setHolidayDate(day),
    });

    // The sheet menu (⋯), the grid row menu (F-29) and the grid day header menu (F-30).
    let menuTitle = 'Sheet actions';
    let menuActions;
    if (menuDay) {
        menuTitle = `${menuDay} (${weekdayShort(menuDay)})`;
        menuActions = [holidayAction(menuDay, `Mark as holiday for all on ${menuDay}`)];
    } else if (menuPlacement) {
        menuTitle = menuPlacement.employeeName || 'Unknown employee';
        menuActions = [
            {
                key: 'fill-present',
                icon: CalendarCheck,
                label: `Mark remaining as Present for ${menuPlacement.employeeName || 'Unknown employee'}`,
                description: 'Fill their Unmarked working days up to a day you choose.',
                onSelect: () => setBulkScope(menuPlacement.placementId),
            },
        ];
    } else {
        menuActions = [
            {
                key: 'fill-present',
                icon: CalendarCheck,
                label: 'Mark remaining as Present',
                description: 'Fill Unmarked working days up to a day you choose, for everyone or one employee.',
                onSelect: () => setBulkScope('all'),
            },
            holidayAction(date, 'Mark as holiday for all'),
        ];
    }

    return (
        <>
            <PageHeader
                title={title}
                subtitle={`Attendance · ${month}`}
                backTo="/attendance"
                actions={
                    canAct && (
                        <IconButton
                            icon={EllipsisVertical}
                            label="Sheet actions"
                            aria-haspopup="dialog"
                            onClick={() => setMenu({})}
                        />
                    )
                }
            />
            <PageContent>
                <div className="space-y-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
                        <ClientSelect
                            label="Client"
                            value={clientId}
                            onChange={(value) => value && value !== clientId && goTo(value, month)}
                            className="sm:w-72"
                        />
                        <MonthPicker value={month} onChange={(m) => m !== month && goTo(clientId, m)} />
                        <SegmentedControl
                            label="View"
                            options={VIEWS}
                            value={view}
                            onChange={(v) => setParam('view', v)}
                            className="w-full sm:ml-auto sm:w-auto"
                        />
                    </div>
                    {resource.status === 'loaded' && (
                        <SyncLine
                            pendingCount={pendingCount}
                            failed={failed}
                            names={names}
                            online={online}
                            onRetry={retry}
                            onDiscard={discard}
                        />
                    )}
                </div>

                <ResourceView
                    resource={resource}
                    skeleton={<SheetSkeleton />}
                    notFoundTitle="Client not found"
                    notFoundAction={
                        <Button variant="secondary" to="/attendance">
                            Back to attendance
                        </Button>
                    }
                    unavailableMessage="Open this month once while online to mark attendance offline."
                >
                    {() => {
                        if (placements.length === 0) {
                            return (
                                <EmptyState
                                    icon={CalendarX2}
                                    title={`No one is placed with this client in ${month}`}
                                    message="Onboard employees on one of the client's contracts to mark their attendance."
                                    action={
                                        <Button variant="secondary" to={`/clients/${encodeURIComponent(clientId)}`}>
                                            Open client
                                        </Button>
                                    }
                                />
                            );
                        }
                        const warning = (
                            <UnmarkedWarning
                                summary={summary}
                                today={today}
                                onShow={view === 'summary' ? null : () => setParam('view', 'summary')}
                            />
                        );
                        if (view === 'summary') {
                            return (
                                <div className="space-y-3">
                                    {warning}
                                    <AttendanceSummary summary={summary} days={days} onOpenDay={openDay} />
                                </div>
                            );
                        }
                        if (view === 'day') {
                            return (
                                <div className="space-y-3">
                                    {warning}
                                    <DayView
                                        placements={placements}
                                        days={days}
                                        date={date}
                                        onDateChange={(d) => setParam('date', d)}
                                        cells={cells}
                                        onMark={onMark}
                                        onOpen={onOpen}
                                        onRetry={retry}
                                        onDiscard={discard}
                                    />
                                </div>
                            );
                        }
                        return (
                            <div className="space-y-3">
                                {warning}
                                {rotateVisible && (
                                    <Alert
                                        tone="info"
                                        title="Turn your phone for a wider view"
                                        action={
                                            <Button size="sm" variant="ghost" icon={RotateCw} onClick={() => setRotateDismissed(true)}>
                                                OK
                                            </Button>
                                        }
                                    >
                                        The grid scrolls sideways. Tap a day to set its status.
                                    </Alert>
                                )}
                                <MonthGrid
                                    placements={placements}
                                    days={days}
                                    cells={cells}
                                    today={today}
                                    onOpen={onOpen}
                                    onRowMenu={onRowMenu}
                                    onDayMenu={onDayMenu}
                                />
                            </div>
                        );
                    }}
                </ResourceView>
            </PageContent>

            <SheetMenu
                open={Boolean(menu) && canAct}
                title={menuTitle}
                actions={menuActions}
                onClose={() => setMenu(null)}
            />
            <BulkPresentSheet
                open={Boolean(bulkScope) && canAct}
                initialScope={bulkScope}
                month={month}
                placements={placements}
                days={days}
                cells={cells}
                today={today}
                online={online}
                onApply={applyFill}
                onClose={() => setBulkScope(null)}
            />
            <HolidaySheet
                open={Boolean(holidayDate) && canAct}
                initialDate={holidayDate}
                month={month}
                placements={placements}
                days={days}
                cells={cells}
                online={online}
                onApply={applyHoliday}
                onClose={() => setHolidayDate(null)}
            />
            <CellSheet
                target={target}
                cell={targetCell}
                onClose={() => setTarget(null)}
                onSave={({ status, note }) => {
                    save({ placementId: target.placement.placementId, date: target.date, status, note });
                    setTarget(null);
                }}
                onClear={() => {
                    save({ placementId: target.placement.placementId, date: target.date, status: null, note: null });
                    setTarget(null);
                }}
                onRetry={(itemId) => {
                    retry(itemId);
                    setTarget(null);
                }}
                onDiscard={(itemId) => {
                    discard(itemId);
                    setTarget(null);
                }}
            />
        </>
    );
}
