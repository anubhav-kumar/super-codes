import Alert from './Alert.jsx';
import Button from './Button.jsx';
import Sheet from './Sheet.jsx';

/**
 * Confirms an action. Extra inputs (a reason, a date) go in `children`.
 * `error` (string or ApiError) is shown above the buttons; `busy` disables them while the action runs.
 */
export default function ConfirmDialog({
    open,
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    tone = 'default',
    busy = false,
    error,
    confirmDisabled = false,
    onConfirm,
    onCancel,
    children,
}) {
    const errorText = error ? (typeof error === 'string' ? error : error.message) : null;
    return (
        <Sheet
            open={open}
            onClose={busy ? undefined : onCancel}
            title={title}
            footer={
                <>
                    <Button variant="secondary" onClick={onCancel} disabled={busy}>
                        {cancelLabel}
                    </Button>
                    <Button
                        variant={tone === 'danger' ? 'danger' : 'primary'}
                        onClick={onConfirm}
                        loading={busy}
                        disabled={confirmDisabled}
                    >
                        {confirmLabel}
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                {message && <p className="text-sm text-ink">{message}</p>}
                {children}
                {errorText && <Alert tone="danger">{errorText}</Alert>}
            </div>
        </Sheet>
    );
}
