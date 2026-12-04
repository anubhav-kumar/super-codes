import { useState } from 'react';
import { NOTES_MAX, updateInvoiceNotes } from '../../api/invoices.js';
import useMutation from '../../hooks/useMutation.js';
import { formatNumber } from '../../utils/format.js';
import { maxLength } from '../../utils/validation.js';
import FormActions from '../form/FormActions.jsx';
import FormError from '../form/FormError.jsx';
import TextArea from '../form/TextArea.jsx';
import Sheet from '../ui/Sheet.jsx';
import { isStaleWrite } from './draftEdit.js';

const check = (value) => maxLength(value, NOTES_MAX, 'notes');

/**
 * "Edit notes" on a draft (F-36): a Sheet with one TextArea (at most 2,000 characters; empty removes the notes).
 * "Save" sends PUT /invoices/{invoiceId} with the new notes and the manual lines unchanged (api updateInvoiceNotes).
 * Online only: offline, Save is disabled with "Connect to the internet to save.".
 *   onSaved(invoice, message), onStale(error) (409 / 404: the page closes the sheet), onClose().
 * Mount it only while open.
 */
export default function NotesSheet({ invoice, onSaved, onStale, onClose }) {
    const [notes, setNotes] = useState(invoice.notes || '');
    const [error, setError] = useState(null);
    const save = useMutation((value) => updateInvoiceNotes(invoice.id, value));

    async function handleSubmit(event) {
        event.preventDefault();
        if (save.running) return;
        const found = check(notes);
        setError(found);
        if (found) return;
        const value = notes.trim() ? notes.trim() : null;
        const res = await save.run(value);
        if (res.ok) onSaved(res.data, 'Notes saved');
        else if (isStaleWrite(res.error)) onStale(res.error);
    }

    const serverError = save.fieldErrors.notes || null;
    const bannerError = save.error && !serverError ? save.error : null;

    return (
        <Sheet open onClose={save.running ? undefined : onClose} title="Edit notes">
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <FormError error={bannerError} />
                <TextArea
                    label="Notes"
                    name="notes"
                    value={notes}
                    onChange={(value) => {
                        setNotes(value);
                        if (error) setError(check(value));
                        if (save.error) save.reset();
                    }}
                    error={error || serverError}
                    hint={`Shown on the invoice. ${formatNumber(notes.length)} of ${formatNumber(NOTES_MAX)} characters. Leave it empty to remove the notes.`}
                    maxLength={NOTES_MAX}
                    rows={6}
                />
                <FormActions submitLabel="Save" submitting={save.running} onCancel={onClose} />
            </form>
        </Sheet>
    );
}
