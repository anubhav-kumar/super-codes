import { ImagePlus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { uploadFile } from '../../api/client.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import { checkFile, formatBytes, IMAGE_TYPES, MAX_IMAGE_BYTES } from '../../utils/files.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import FileImage from './FileImage.jsx';

const CHECKERBOARD = {
    backgroundColor: '#ffffff',
    backgroundImage:
        'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
    backgroundSize: '16px 16px',
    backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
};

/**
 * Pick a file, check type and size, upload it with progress, then hand the key to the page to save.
 * Follows frontend-architecture.md section 15:
 *   1. requestUpload({ fileName, contentType, size }) -> the API's { key, uploadUrl, uploadHeaders, url }
 *      (or the api/client.js result whose `data` is that object)
 *   2. client.uploadFile(uploadUrl, uploadHeaders, file, { onProgress, signal })
 *   3. onUploaded({ key, url }) -> Promise; the page saves the key on its record
 * Retry after a failed upload always starts again at step 1 with a new upload URL. A 403 or 412 from S3
 * is retried once that way by itself. If step 3 fails, Retry repeats only step 3 with the same key.
 * Replace is always a new upload with a new key. Uploads are online only.
 *
 * Props:
 *   label, url (current file url from the API), alt, hint, chooseLabel, itemLabel ("Logo": "Logo uploaded but not saved.")
 *   types, maxBytes, typeMessage, noun: browser checks (defaults: PNG or JPG, 2 MB)
 *   requestUpload, onUploaded: as above
 *   onRemove: () => Promise, shows "Remove" with a confirm (removeTitle, removeMessage, removeLabel)
 *   disabled, disabledReason: e.g. "Save the agency details first, then add your logo."
 */
export default function FileUploadField({
    label,
    url,
    alt = '',
    hint = 'PNG or JPG, up to 2 MB',
    chooseLabel = 'Choose image',
    itemLabel = 'File',
    types = IMAGE_TYPES,
    maxBytes = MAX_IMAGE_BYTES,
    typeMessage = 'Choose a PNG or JPG image.',
    noun = 'an image',
    requestUpload,
    onUploaded,
    onRemove,
    removeTitle = 'Remove this file?',
    removeMessage,
    removeLabel = 'Remove',
    disabled = false,
    disabledReason,
}) {
    const inputId = useId();
    const inputRef = useRef(null);
    const controllerRef = useRef(null);
    const { online } = useOnlineStatus();

    // phase: idle | uploading | upload-failed | saving | save-failed
    const [phase, setPhase] = useState('idle');
    const [progress, setProgress] = useState(0);
    const [message, setMessage] = useState(null);
    const [file, setFile] = useState(null);
    const [uploaded, setUploaded] = useState(null); // { key, url } waiting to be saved
    const [confirmRemove, setConfirmRemove] = useState(false);
    const [removing, setRemoving] = useState(false);
    const [removeError, setRemoveError] = useState(null);

    useEffect(() => () => controllerRef.current && controllerRef.current.abort(), []);

    const busy = phase === 'uploading' || phase === 'saving' || removing;
    const blocked = disabled || !online;

    const save = async (result) => {
        setPhase('saving');
        setMessage(null);
        try {
            await onUploaded(result);
            setUploaded(null);
            setFile(null);
            setPhase('idle');
        } catch (err) {
            setUploaded(result);
            setMessage(err && err.offline ? 'You are offline. Nothing was saved.' : err && err.message);
            setPhase('save-failed');
        }
    };

    const upload = async (picked) => {
        const controller = new AbortController();
        controllerRef.current = controller;
        setPhase('uploading');
        setProgress(0);
        setMessage(null);
        try {
            let target = null;
            for (let attempt = 0; attempt < 2; attempt += 1) {
                const res = await requestUpload({ fileName: picked.name, contentType: picked.type, size: picked.size });
                target = res && res.uploadUrl ? res : res && res.data;
                try {
                    await uploadFile(target.uploadUrl, target.uploadHeaders, picked, {
                        onProgress: (p) => setProgress(p),
                        signal: controller.signal,
                    });
                    break;
                } catch (err) {
                    // Expired URL, changed headers (403) or an existing key (412): get a new URL once.
                    if (attempt === 0 && err && (err.status === 403 || err.status === 412)) continue;
                    throw err;
                }
            }
            controllerRef.current = null;
            await save({ key: target.key, url: target.url });
        } catch (err) {
            controllerRef.current = null;
            if (err && err.name === 'AbortError') {
                setPhase('idle');
                setFile(null);
                return;
            }
            setMessage(err && err.status === 400 && err.message ? err.message : null);
            setPhase('upload-failed');
        }
    };

    const onPick = (event) => {
        const picked = event.target.files && event.target.files[0];
        event.target.value = ''; // allow picking the same file again
        if (!picked) return;
        const problem = checkFile(picked, { types, maxBytes, typeMessage, noun });
        if (problem) {
            setFile(null);
            setPhase('idle');
            setMessage(problem);
            return;
        }
        setFile(picked);
        upload(picked);
    };

    const choose = () => inputRef.current && inputRef.current.click();

    const doRemove = async () => {
        setRemoving(true);
        setRemoveError(null);
        try {
            await onRemove();
            setConfirmRemove(false);
        } catch (err) {
            setRemoveError(err && err.offline ? 'You are offline. Nothing was saved.' : err);
        } finally {
            setRemoving(false);
        }
    };

    return (
        <div>
            {label && (
                <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-ink">
                    {label}
                </label>
            )}
            <input
                ref={inputRef}
                id={inputId}
                type="file"
                accept={types ? types.join(',') : undefined}
                className="sr-only"
                onChange={onPick}
                disabled={blocked || busy}
                tabIndex={-1}
            />

            <div className="rounded-lg border-2 border-dashed border-line bg-canvas p-4">
                {url ? (
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                        <div className="h-20 w-40 shrink-0 overflow-hidden rounded-md border border-line" style={CHECKERBOARD}>
                            <FileImage url={url} alt={alt} aspect={null} className="h-20 w-40" />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button variant="secondary" size="sm" icon={Upload} onClick={choose} disabled={blocked || busy}>
                                Replace
                            </Button>
                            {onRemove && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    icon={Trash2}
                                    className="text-danger-700 hover:bg-danger-50"
                                    onClick={() => {
                                        setRemoveError(null);
                                        setConfirmRemove(true);
                                    }}
                                    disabled={blocked || busy}
                                >
                                    {removeLabel}
                                </Button>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center gap-2 py-2 text-center">
                        <ImagePlus aria-hidden="true" className="h-8 w-8 text-ink-muted" />
                        <Button variant="secondary" onClick={choose} disabled={blocked || busy}>
                            {chooseLabel}
                        </Button>
                    </div>
                )}

                {(phase === 'uploading' || phase === 'saving') && (
                    <div className="mt-4 space-y-2" aria-live="polite">
                        <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="min-w-0 truncate text-ink">
                                {phase === 'saving' ? 'Saving…' : `Uploading ${file ? file.name : ''}`}
                                {file && phase === 'uploading' && (
                                    <span className="text-ink-muted"> ({formatBytes(file.size)})</span>
                                )}
                            </span>
                            <span className="shrink-0 font-medium text-ink tabular-nums">{Math.round(progress * 100)}%</span>
                        </div>
                        <div
                            className="h-2 overflow-hidden rounded-full bg-line"
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(progress * 100)}
                        >
                            <div className="h-full bg-primary-600 transition-[width]" style={{ width: `${progress * 100}%` }} />
                        </div>
                        {phase === 'uploading' && (
                            <Button variant="ghost" size="sm" onClick={() => controllerRef.current && controllerRef.current.abort()}>
                                Cancel
                            </Button>
                        )}
                    </div>
                )}
            </div>

            {phase === 'upload-failed' && (
                <Alert
                    tone="danger"
                    className="mt-2"
                    action={
                        <Button size="sm" variant="secondary" icon={RotateCcw} onClick={() => file && upload(file)} disabled={!online || !file}>
                            Retry
                        </Button>
                    }
                >
                    {message || 'Upload failed. Try again.'}
                </Alert>
            )}
            {phase === 'save-failed' && (
                <Alert
                    tone="danger"
                    className="mt-2"
                    title={`${itemLabel} uploaded but not saved.`}
                    action={
                        <Button size="sm" variant="secondary" icon={RotateCcw} onClick={() => uploaded && save(uploaded)} disabled={!online}>
                            Retry
                        </Button>
                    }
                >
                    {message}
                </Alert>
            )}
            {phase === 'idle' && message && <p className="mt-1 text-sm text-danger-700">{message}</p>}

            <p className="mt-1 text-sm text-ink-muted">
                {disabled && disabledReason ? disabledReason : !online ? 'Connect to the internet to upload' : hint}
            </p>

            {onRemove && (
                <ConfirmDialog
                    open={confirmRemove}
                    title={removeTitle}
                    message={removeMessage}
                    confirmLabel={removeLabel}
                    tone="danger"
                    busy={removing}
                    error={removeError}
                    onConfirm={doRemove}
                    onCancel={() => setConfirmRemove(false)}
                />
            )}
        </div>
    );
}
