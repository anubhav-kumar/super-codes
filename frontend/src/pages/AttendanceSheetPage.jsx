import { CalendarX2, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import CellSheet from '../components/attendance/CellSheet.jsx';
import DayView from '../components/attendance/DayView.jsx';
import MonthGrid from '../components/attendance/MonthGrid.jsx';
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
} from '../utils/attendance.js';
import { currentMonth, monthDays, todayIso } from '../utils/format.js';

// Day and Month views (F-28). F-31 adds { value: 'summary', label: 'Summary' } here.
const VIEWS = [
    { value: 'day', label: 'Day' },
    { value: 'month', label: 'Month' },
];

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
 * Room is left for F-29 (bulk Present), F-30 (holiday for all) and F-31 (Summary view, Unmarked warning).
 */
export default function AttendanceSheetPage() {
    const { clientId, month: monthParam } = useParams();
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const toast = useToast();
    const { online } = useOnlineStatus();
    const validMonth = isMonth(monthParam);
    const month = validMonth ? monthParam : currentMonth();

    const { resource, sheet, cells, pendingCount, failed, mark, retry, discard } = useAttendanceSheet(clientId, month, {
        enabled: validMonth,
    });

    const [large] = useState(isLargeScreen);
    const view = VIEWS.some((v) => v.value === params.get('view')) ? params.get('view') : large ? 'month' : 'day';
    const days = useMemo(() => monthDays(month), [month]);
    const today = todayIso();
    const date = days.includes(params.get('date')) ? params.get('date') : days.includes(today) ? today : days[0];

    const [target, setTarget] = useState(null);
    const [showRotate] = useState(() => !large && !rotateHintSeen());
    const [rotateDismissed, setRotateDismissed] = useState(false);
    const rotateVisible = showRotate && !rotateDismissed && view === 'month';

    useEffect(() => {
        if (clientId) setRecentClientId(clientId);
    }, [clientId]);
    useEffect(() => {
        if (rotateVisible) markRotateHintSeen();
    }, [rotateVisible]);
    // A cell sheet belongs to one month and client.
    useEffect(() => setTarget(null), [clientId, month]);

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

    if (!validMonth) {
        return <Navigate to={`/attendance/${encodeURIComponent(clientId)}/${currentMonth()}`} replace />;
    }

    const targetCell = target ? cells.get(cellKey(target.placement.placementId, target.date)) : undefined;
    const title = (sheet && sheet.clientName) || 'Attendance';

    return (
        <>
            <PageHeader title={title} subtitle={`Attendance · ${month}`} backTo="/attendance" />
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
                        if (view === 'day') {
                            return (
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
                            );
                        }
                        return (
                            <div className="space-y-3">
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
                                <MonthGrid placements={placements} days={days} cells={cells} today={today} onOpen={onOpen} />
                            </div>
                        );
                    }}
                </ResourceView>
            </PageContent>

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
