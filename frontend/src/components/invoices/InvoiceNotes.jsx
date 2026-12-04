import Card from '../ui/Card.jsx';

/**
 * The invoice notes card. Hidden when there are no notes, unless `actions` is given:
 * F-36 passes "Edit notes" here on drafts (it opens NotesSheet), and then the card shows "No notes" when empty.
 */
export default function InvoiceNotes({ invoice, actions, className = '' }) {
    const notes = invoice.notes;
    if (!notes && !actions) return null;
    return (
        <Card title="Notes" actions={actions} className={className}>
            {notes ? (
                <p className="text-sm break-words whitespace-pre-line text-ink">{notes}</p>
            ) : (
                <p className="text-sm text-ink-muted">No notes</p>
            )}
        </Card>
    );
}
