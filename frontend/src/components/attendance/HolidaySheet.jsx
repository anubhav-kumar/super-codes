import { useEffect, useMemo, useState } from 'react';
import { maxLength } from '../../utils/validation.js';
import {
    NOTE_MAX,
    employeeLabel,
    existingHolidayNote,
    holidayPlan,
    statusLabel,
    weekdayShort,
} from '../../utils/attendance.js';
import DateField from '../form/DateField.jsx';
import TextField from '../form/TextField.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import Sheet from '../ui/Sheet.jsx';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const syncText = (cell) => (cell.sync === 'pending' ? ' (waiting to sync)' : cell.sync === 'failed' ? ' (not saved)' : '');

/**
 * "Mark as holiday for all" (F-30): a date in the month and an optional note ("National Day"), a preview of who gets
 * Holiday, then Apply. Every placement active on the date gets Holiday (one OVERWRITE batch). If any of them already
 * has another status that day in the merged view (changes waiting to sync included), a ConfirmDialog lists them
 * before anything is queued.
 *   initialDate   the day to start with (the Day view's date, or the Month view day header that was tapped)
 *   onApply({ date, placementIds, note }) -> Promise; the sheet closes when it resolves
 */
export default function HolidaySheet({ open, initialDate, month, placements, days, cells, online, onApply, onClose }) {
    const [date, setDate] = useState('');
    const [note, setNote] = useState('');
    const [noteTouched, setNoteTouched] = useState(false);
    const [noteError, setNoteError] = useState(null);
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!open) return;
        setDate(days.includes(initialDate) ? initialDate : days[0]);
        setNote('');
        setNoteTouched(false);
        setNoteError(null);
        setConfirming(false);
        setBusy(false);
        // Reset only when the sheet opens, not on every sync of the merged view.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, initialDate]);

    const validDate = days.includes(date);
    const plan = useMemo(
        () => (open && validDate ? holidayPlan({ placements, cells, date }) : { targets: [], conflicts: [], alreadyHoliday: 0 }),
        [open, validDate, placements, cells, date]
    );

    // Until the note is edited, it follows the day: the note of a Holiday already on it, so applying again keeps it.
    useEffect(() => {
        if (!open || noteTouched || !validDate) return;
        setNote(existingHolidayNote({ placements, cells, date }));
    }, [open, noteTouched, validDate, placements, cells, date]);

    if (!open) return null;

    const targets = plan.targets;
    const conflicts = plan.conflicts;

    const send = async () => {
        setBusy(true);
        try {
            await onApply({ date, placementIds: targets.map((p) => p.placementId), note: note.trim() || null });
        } finally {
            setBusy(false);
        }
    };

    const apply = () => {
        if (busy || targets.length === 0) return;
        const err = maxLength(note, NOTE_MAX, 'note');
        if (err) {
            setNoteError(err);
            return;
        }
        if (conflicts.length > 0) setConfirming(true);
        else send();
    };

    if (confirming) {
        const kinds = [...new Set(conflicts.map((c) => statusLabel(c.cell.status)))].join(', ');
        return (
            <ConfirmDialog
                open
                title="Replace with Holiday?"
                message={`${plural(conflicts.length, 'employee already has', 'employees already have')} a status on ${date} (${kinds}). Replace it with Holiday?`}
                confirmLabel="Replace with Holiday"
                cancelLabel="Back"
                busy={busy}
                onConfirm={send}
                onCancel={() => setConfirming(false)}
            >
                <ul className="divide-y divide-line rounded-lg border border-line">
                    {conflicts.map(({ placement, cell }) => (
                        <li key={placement.placementId} className="flex gap-2 px-3 py-2 text-sm">
                            <span className="min-w-0 flex-1 truncate text-ink">{employeeLabel(placement)}</span>
                            <span className="shrink-0 text-ink-muted">
                                {statusLabel(cell.status)}
                                {syncText(cell)}
                            </span>
                        </li>
                    ))}
                </ul>
                <p className="text-sm text-ink-muted">
                    {plural(targets.length, 'employee gets', 'employees get')} Holiday on {date}. A note they have on
                    that day is replaced by the holiday note, or removed if the holiday has none.
                </p>
            </ConfirmDialog>
        );
    }

    return (
        <Sheet
            open={open}
            onClose={busy ? undefined : onClose}
            title="Mark as holiday for all"
            footer={
                <>
                    <Button variant="ghost" onClick={onClose} disabled={busy}>
                        Cancel
                    </Button>
                    <Button onClick={apply} loading={busy} disabled={targets.length === 0}>
                        {targets.length > 0 ? `Mark ${plural(targets.length, 'employee', 'employees')}` : 'Mark'}
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <DateField
                    label="Date"
                    value={date}
                    onChange={(value) => setDate(value)}
                    min={days[0]}
                    max={days[days.length - 1]}
                    error={validDate ? null : `Choose a day in ${month}.`}
                />
                <TextField
                    label="Note"
                    value={note}
                    onChange={(value) => {
                        setNote(value);
                        setNoteTouched(true);
                        if (noteError) setNoteError(maxLength(value, NOTE_MAX, 'note'));
                    }}
                    maxLength={NOTE_MAX}
                    placeholder="e.g. National Day"
                    error={noteError}
                    hint="Optional. Saved on every employee's day."
                />

                <div role="status" className="rounded-lg border border-line bg-canvas p-3">
                    {!validDate ? (
                        <p className="text-sm text-ink-muted">Choose the holiday's date.</p>
                    ) : targets.length === 0 ? (
                        <p className="text-sm text-ink">No one is on a placement with this client on {date}.</p>
                    ) : (
                        <>
                            <p className="text-sm font-semibold text-ink">
                                {plural(targets.length, 'employee gets', 'employees get')} Holiday on {date} ({weekdayShort(date)})
                            </p>
                            <ul className="mt-2 space-y-1">
                                {targets.map((p) => {
                                    const conflict = conflicts.find((c) => c.placement.placementId === p.placementId);
                                    return (
                                        <li key={p.placementId} className="flex gap-2 text-sm">
                                            <span className="min-w-0 flex-1 truncate text-ink">{employeeLabel(p)}</span>
                                            {conflict && (
                                                <span className="shrink-0 text-warning-700">
                                                    now {statusLabel(conflict.cell.status)}
                                                    {syncText(conflict.cell)}
                                                </span>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                            {plan.alreadyHoliday > 0 && (
                                <p className="mt-2 text-sm text-ink-muted">
                                    {plural(plan.alreadyHoliday, 'employee is', 'employees are')} already Holiday on this
                                    day; only the note is set again.
                                </p>
                            )}
                        </>
                    )}
                </div>

                {conflicts.length > 0 && (
                    <Alert tone="warning" title={`${plural(conflicts.length, 'employee has', 'employees have')} another status on this day`}>
                        You are asked to confirm before it is replaced with Holiday.
                    </Alert>
                )}
                {!online && (
                    <Alert tone="info" title="You are offline">
                        The holiday is saved on this device and sent when you are back online.
                    </Alert>
                )}
            </div>
        </Sheet>
    );
}
