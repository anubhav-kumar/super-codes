import { useState } from 'react';
import { endContract } from '../../api/contracts.js';
import useMutation from '../../hooks/useMutation.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import { formatDate, todayIso } from '../../utils/format.js';
import { isDateOnOrAfter, required } from '../../utils/validation.js';
import DateField from '../form/DateField.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import { namedPlacements } from './contractList.js';

export const END_CONTRACT_OFFLINE_HINT = 'Connect to the internet to end this contract.';

/**
 * Default end date: today; but not after an end date the contract already has, and never before its start.
 * (Today may be before the start for a contract that has not begun, or after an end date that has passed.)
 */
export function defaultEndDate(contract, today = todayIso()) {
    let date = today;
    if (contract.endDate && contract.endDate < date) date = contract.endDate;
    if (contract.startDate && date < contract.startDate) date = contract.startDate;
    return date;
}

const plural = (n, one, many) => (n === 1 ? one : many);

/** Placements still running after `date` (no end date or a later one), which the backend ends on `date`. */
function runningAfter(placements, date) {
    return (placements || []).filter((p) => p.startDate <= date && (!p.endDate || p.endDate > date));
}

/** Placements that start after `date`: the backend refuses to end the contract (PLACEMENTS_START_AFTER_END). */
function startingAfter(placements, date) {
    return (placements || []).filter((p) => p.startDate > date);
}

function check(endDate, contract) {
    const start = contract.startDate;
    return (
        required(endDate, 'End date') ||
        isDateOnOrAfter(endDate, start, `End date can't be before the contract start (${formatDate(start)})`)
    );
}

function serverErrorText(error, contract) {
    if (!error) return null;
    if (error.code === 'PLACEMENTS_START_AFTER_END') {
        const names = namedPlacements(error, contract.placements);
        const list = names.length ? `: ${names.join(', ')}` : '';
        return `Some placements start after this date${list}. Choose a later end date, or change those placements first.`;
    }
    if (error.code === 'CONTRACT_ENDED') return 'This contract has already ended. Cancel to see its details.';
    if (error.code === 'CONTRACT_NOT_FOUND') return 'This contract no longer exists.';
    return error;
}

/**
 * "End contract" confirmation (F-24). Asks for an end date (default today, not before the start), says which
 * placements end with it, and calls POST /contracts/{contractId}/end. Online only: offline the dialog opens but
 * "End contract" is disabled with "Connect to the internet to end this contract."
 *
 *   contract  the ContractDetails shown on the details screen (placements included)
 *   open
 *   onCancel({ stale })  closed without ending; `stale` is true when the API said it had already ended
 *   onEnded(details)  after the API confirmed (the ContractDetails it returned); the page toasts and reloads
 * Mount it only while open (or give it a `key`), so each opening starts from the default date.
 */
export default function EndContractDialog({ contract, open, onCancel, onEnded }) {
    const { online } = useOnlineStatus();
    const [endDate, setEndDate] = useState(() => defaultEndDate(contract));
    const [error, setError] = useState(null);
    const end = useMutation((date) => endContract(contract.id, date));

    const validDate = !check(endDate, contract);
    const trimmed = validDate ? runningAfter(contract.placements, endDate) : [];
    const blocking = validDate ? startingAfter(contract.placements, endDate) : [];

    function changeDate(value) {
        setEndDate(value);
        if (error) setError(check(value, contract));
        if (end.error) end.reset();
    }

    async function confirm() {
        if (end.running) return;
        const found = check(endDate, contract);
        setError(found);
        if (found) return;
        const res = await end.run(endDate);
        if (res.ok) onEnded(res.data);
    }

    function cancel() {
        if (end.running) return;
        // Someone else ended it meanwhile: the page should load the contract again.
        onCancel({ stale: Boolean(end.error && end.error.code === 'CONTRACT_ENDED') });
    }

    const fieldError =
        error ||
        (end.error && end.error.code === 'VALIDATION_FAILED'
            ? `End date can't be before the contract start (${formatDate(contract.startDate)})`
            : null);

    let placementsText = 'No placements are still running after this date.';
    if (trimmed.length) {
        placementsText = `${trimmed.length} ${plural(trimmed.length, 'placement is', 'placements are')} still running after this date and ${plural(trimmed.length, 'ends', 'end')} on it too: ${trimmed
            .map((p) => p.employeeName || 'Unknown employee')
            .join(', ')}.`;
    }

    return (
        <ConfirmDialog
            open={open}
            title={`End ${contract.reference}?`}
            message="The contract moves to Ended and can't get new placements. Placements still running after this date end on it too."
            confirmLabel="End contract"
            tone="danger"
            busy={end.running}
            error={end.error && end.error.code !== 'VALIDATION_FAILED' ? serverErrorText(end.error, contract) : null}
            confirmDisabled={!online || blocking.length > 0}
            onConfirm={confirm}
            onCancel={cancel}
        >
            <DateField
                label="End date"
                name="endDate"
                value={endDate}
                onChange={changeDate}
                min={contract.startDate || undefined}
                error={fieldError}
                hint={`The last day of the contract. Not before its start (${formatDate(contract.startDate)}).`}
                required
            />
            {validDate &&
                (blocking.length ? (
                    <p className="text-sm text-danger-700">
                        {`${blocking.length} ${plural(blocking.length, 'placement starts', 'placements start')} after this date: ${blocking
                            .map((p) => p.employeeName || 'Unknown employee')
                            .join(', ')}. Choose a later end date, or change ${plural(blocking.length, 'that placement', 'those placements')} first.`}
                    </p>
                ) : (
                    <p className="text-sm text-ink">{placementsText}</p>
                ))}
            {!online && <p className="text-sm text-ink-muted">{END_CONTRACT_OFFLINE_HINT}</p>}
        </ConfirmDialog>
    );
}
