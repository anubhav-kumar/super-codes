import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import Button from '../ui/Button.jsx';

/**
 * Save and Cancel row at the end of a form. Save is the form's submit button.
 * With onlineOnly (default), Save is disabled offline with "Connect to the internet to save."
 * `extra` is shown on the left (e.g. a Delete button).
 */
export default function FormActions({
    submitLabel = 'Save',
    submitting = false,
    cancelTo,
    cancelLabel = 'Cancel',
    onCancel,
    onlineOnly = true,
    disabled = false,
    extra,
}) {
    const { online } = useOnlineStatus();
    const blocked = onlineOnly && !online;
    return (
        <div className="space-y-2 pt-2">
            {blocked && <p className="text-sm text-ink-muted">Connect to the internet to save.</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                {extra && <div className="sm:mr-auto">{extra}</div>}
                <div className="flex flex-col-reverse gap-2 sm:ml-auto sm:flex-row">
                    {(cancelTo || onCancel) && (
                        <Button variant="secondary" to={cancelTo} onClick={onCancel} disabled={submitting}>
                            {cancelLabel}
                        </Button>
                    )}
                    <Button type="submit" loading={submitting} disabled={blocked || disabled}>
                        {submitLabel}
                    </Button>
                </div>
            </div>
        </div>
    );
}
