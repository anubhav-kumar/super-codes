import { useEffect, useState } from 'react';
import { maxLength } from '../../utils/validation.js';
import { NOTE_MAX, STATUSES, batchName, batchSize, isWeeklyOff, statusLabel, weekdayShort } from '../../utils/attendance.js';
import TextArea from '../form/TextArea.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Sheet from '../ui/Sheet.jsx';

/**
 * One day of one placement (F-28): the seven statuses with color dots, a note, Save and Clear.
 * A single instance serves the whole sheet; `target` picks the cell ({ placement, date }) or null when closed.
 *   cell       the merged cell ({ status, note, sync, itemId, error, batch, op }) or undefined (Unmarked)
 *   onSave({ status, note }), onClear(), onRetry(itemId), onDiscard(itemId), onClose()
 * Saving and clearing work offline: they go through the outbox and show as pending.
 */
export default function CellSheet({ target, cell, onSave, onClear, onRetry, onDiscard, onClose }) {
    const open = Boolean(target);
    const [status, setStatus] = useState(null);
    const [note, setNote] = useState('');
    const [noteError, setNoteError] = useState(null);

    const key = target ? `${target.placement.placementId}|${target.date}` : '';
    useEffect(() => {
        if (!key) return;
        setStatus((cell && cell.status) || null);
        setNote((cell && cell.note) || '');
        setNoteError(null);
        // Reset only when another cell opens, not when this cell syncs.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    if (!open) return null;
    const { placement, date } = target;
    const name = placement.employeeName || 'Unknown employee';
    const hasEntry = Boolean(cell && cell.status);
    const impliedOff = !hasEntry && isWeeklyOff(placement, date);

    const save = () => {
        const err = maxLength(note, NOTE_MAX, 'note');
        if (err) {
            setNoteError(err);
            return;
        }
        onSave({ status, note: note.trim() || null });
    };

    return (
        <Sheet
            open={open}
            onClose={onClose}
            title={`${name} · ${date} (${weekdayShort(date)})`}
            footer={
                <>
                    {hasEntry && (
                        <Button variant="secondary" onClick={onClear} className="mr-auto">
                            Clear
                        </Button>
                    )}
                    <Button variant="ghost" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button onClick={save} disabled={!status}>
                        Save
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                {cell && cell.sync === 'failed' && (
                    <Alert
                        tone="danger"
                        title={`Not saved: ${cell.error || 'Unknown error'}`}
                        action={
                            <div className="flex gap-1">
                                <Button size="sm" variant="secondary" onClick={() => onRetry(cell.itemId)}>
                                    Retry
                                </Button>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-danger-700 hover:bg-danger-50"
                                    onClick={() => onDiscard(cell.itemId)}
                                >
                                    Discard
                                </Button>
                            </div>
                        }
                    >
                        {statusLabel(cell.status)} was not saved.
                        {cell.batch > 1 &&
                            ` It is part of "${batchName(cell.op, date)}" (${batchSize(cell.op, cell.batch)}): Retry and Discard apply to all of them.`}
                    </Alert>
                )}
                {cell && cell.sync === 'pending' && (
                    <p className="text-sm text-warning-700">
                        Waiting to sync: {statusLabel(cell.status)}
                        {cell.batch > 0 ? ` (${batchName(cell.op, date)})` : ''}.
                    </p>
                )}
                {impliedOff && (
                    <p className="text-sm text-ink-muted">A weekly off day under the contract. Nothing is saved for it yet.</p>
                )}

                <fieldset>
                    <legend className="mb-1 block text-sm font-medium text-ink">Status</legend>
                    <div className="divide-y divide-line rounded-lg border border-line">
                        {STATUSES.map((s) => {
                            const on = status === s.value;
                            return (
                                <label
                                    key={s.value}
                                    className={`flex min-h-11 cursor-pointer items-center gap-3 px-3 ${on ? 'bg-primary-50' : 'hover:bg-canvas'}`}
                                >
                                    <input
                                        type="radio"
                                        name="attendance-status"
                                        value={s.value}
                                        checked={on}
                                        onChange={() => setStatus(s.value)}
                                        className="h-4 w-4 accent-primary-600"
                                    />
                                    <span aria-hidden="true" className={`h-3 w-3 shrink-0 rounded-full ${s.dot}`} />
                                    <span className="flex-1 text-sm text-ink">{s.label}</span>
                                    <span className="text-xs text-ink-muted">{s.short}</span>
                                </label>
                            );
                        })}
                    </div>
                </fieldset>

                <TextArea
                    label="Note"
                    value={note}
                    onChange={(value) => {
                        setNote(value);
                        if (noteError) setNoteError(maxLength(value, NOTE_MAX, 'note'));
                    }}
                    maxLength={NOTE_MAX}
                    rows={2}
                    error={noteError}
                    hint={`Optional, up to ${NOTE_MAX} characters.`}
                />
            </div>
        </Sheet>
    );
}
