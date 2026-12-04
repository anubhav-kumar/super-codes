import { useState } from 'react';
import { endPlacement } from '../../api/placements.js';
import useMutation from '../../hooks/useMutation.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import { formatDate, todayIso } from '../../utils/format.js';
import { firstError, isDateOnOrAfter, isDateOnOrBefore, required } from '../../utils/validation.js';
import { contractDates, namedPlacements } from '../contracts/contractList.js';
import DateField from '../form/DateField.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';

export const END_PLACEMENT_OFFLINE_HINT = 'Connect to the internet to end this placement.';

/**
 * Default end date: today; but not after the contract's end date (an Ended contract, or one whose end has passed),
 * and never before the placement's start (an upcoming placement).
 */
export function defaultPlacementEndDate(placement, contract, today = todayIso()) {
    let date = today;
    if (contract.endDate && contract.endDate < date) date = contract.endDate;
    if (placement.startDate && date < placement.startDate) date = placement.startDate;
    return date;
}

function check(endDate, placement, contract) {
    return firstError(
        required(endDate, 'End date'),
        isDateOnOrAfter(endDate, placement.startDate, `End date can't be before the placement start (${formatDate(placement.startDate)})`),
        isDateOnOrBefore(endDate, contract.endDate, `End date can't be after the contract end (${formatDate(contract.endDate)})`)
    );
}

function serverErrorText(error, contract) {
    if (!error) return null;
    switch (error.code) {
        case 'PLACEMENT_OUTSIDE_CONTRACT':
            return `The end date must be within the contract dates (${contractDates(contract)}). The contract may have changed: cancel and check its dates.`;
        case 'PLACEMENT_OVERLAP': {
            const names = namedPlacements(error, contract.placements);
            const list = names.length ? `: ${names.join(', ')}` : '';
            return `This date reaches another placement of this employee on this contract${list}. Choose an earlier date.`;
        }
        case 'PLACEMENT_NOT_FOUND':
            return 'This placement no longer exists.';
        default:
            return error;
    }
}

/**
 * "End placement" confirmation (F-26). Asks for an end date (default today, not before the placement start, not
 * after the contract end) and calls POST /contracts/placements/{placementId}/end. Online only: offline the dialog
 * opens but "End placement" is disabled with "Connect to the internet to end this placement."
 *
 *   placement  the Placement being ended
 *   contract   its ContractDetails (dates and placements, for the checks and the overlap names)
 *   open
 *   onCancel()
 *   onEnded(placement)  after the API confirmed, with the Placement it returned
 * Mount it only while open, so each opening starts from the default date.
 */
export default function EndPlacementDialog({ placement, contract, open, onCancel, onEnded }) {
    const { online } = useOnlineStatus();
    const [endDate, setEndDate] = useState(() => defaultPlacementEndDate(placement, contract));
    const [error, setError] = useState(null);
    const end = useMutation((date) => endPlacement(placement.id, date));
    const name = placement.employeeName || 'this employee';

    function changeDate(value) {
        setEndDate(value);
        if (error) setError(check(value, placement, contract));
        if (end.error) end.reset();
    }

    async function confirm() {
        if (end.running) return;
        const found = check(endDate, placement, contract);
        setError(found);
        if (found) return;
        const res = await end.run(endDate);
        if (res.ok) onEnded(res.data);
    }

    function cancel() {
        if (!end.running) onCancel();
    }

    const serverFieldError = end.error && end.error.code === 'VALIDATION_FAILED' ? end.fieldErrors.endDate || null : null;
    const bounds = contract.endDate
        ? `Between the placement start (${formatDate(placement.startDate)}) and the contract end (${formatDate(contract.endDate)}).`
        : `Not before the placement start (${formatDate(placement.startDate)}).`;

    return (
        <ConfirmDialog
            open={open}
            title="End placement?"
            message={`The last day ${name} works on this contract. Attendance can't be marked after this date.`}
            confirmLabel="End placement"
            tone="danger"
            busy={end.running}
            error={end.error && !serverFieldError ? serverErrorText(end.error, contract) : null}
            confirmDisabled={!online}
            onConfirm={confirm}
            onCancel={cancel}
        >
            <DateField
                label="End date"
                name="endDate"
                value={endDate}
                onChange={changeDate}
                min={placement.startDate || undefined}
                max={contract.endDate || undefined}
                error={error || serverFieldError}
                hint={bounds}
                required
            />
            {!online && <p className="text-sm text-ink-muted">{END_PLACEMENT_OFFLINE_HINT}</p>}
        </ConfirmDialog>
    );
}
