import { useCallback, useRef, useState } from 'react';
import { canShareFiles, hasUserActivation, sharePdfFile, shareTitle } from '../pdf/sharePdf.js';
import { PDF_ERROR_MESSAGE } from './useInvoicePdf.js';
import useToast from './useToast.js';

export const SHARE_READY_MESSAGE = 'PDF ready. Tap Share again to send it.';

/**
 * F-40 "Share PDF": the same PDF as F-39 (pdf.makePdf() from useInvoicePdf), sent to the system share sheet.
 *   const share = useInvoicePdfShare(invoice, pdf);
 *   share.supported   false where files cannot be shared (the button is hidden; Download stays)
 *   share.busy        true while the PDF is being made for sharing
 *   share.ready       true when the PDF is made but the tap expired: the next tap shares it at once
 *   share.share()     the tap handler
 *
 * navigator.share needs a live tap (transient user activation, about 5 s in Chrome). Making the PDF usually fits in
 * that window, so one tap normally opens the share sheet. When it does not (slow phone, slow logo), the made File is
 * kept for this invoice, the button turns primary ("Tap again to share") with an info toast, and the second tap shares
 * it immediately. The File stays kept while the same Invoice object is on screen, so sharing again is instant; a
 * reload (new Invoice object) makes a fresh PDF.
 * Closing the share sheet (AbortError) is not an error. Other failures show the F-39 toast; Download stays available.
 */
export default function useInvoicePdfShare(invoice, pdf) {
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const [readyFor, setReadyFor] = useState(null);
    const kept = useRef(null); // { invoice, file }
    const running = useRef(false);

    const share = useCallback(async () => {
        if (running.current || pdf.busy || pdf.unavailable) return;
        running.current = true;
        let madeNow = false;
        try {
            let file = kept.current && kept.current.invoice === invoice ? kept.current.file : null;
            if (!file) {
                setBusy(true);
                const { blob, fileName } = await pdf.makePdf();
                file = new File([blob], fileName, { type: 'application/pdf' });
                kept.current = { invoice, file };
                madeNow = true;
                if (!hasUserActivation()) {
                    setReadyFor(invoice);
                    toast.show(SHARE_READY_MESSAGE, { tone: 'info', duration: 5000 });
                    return;
                }
            }
            await sharePdfFile(file, shareTitle(invoice));
            setReadyFor(null);
        } catch (err) {
            const name = err && err.name;
            if (name === 'AbortError') {
                setReadyFor(null);
            } else if (name === 'NotAllowedError' && madeNow) {
                // The tap expired while the PDF was being made: keep it and share on the next tap.
                setReadyFor(invoice);
                toast.show(SHARE_READY_MESSAGE, { tone: 'info', duration: 5000 });
            } else {
                console.error('Invoice PDF share failed', err);
                setReadyFor(null);
                toast.show((err && err.userMessage) || PDF_ERROR_MESSAGE, { tone: 'danger', duration: 5000 });
            }
        } finally {
            running.current = false;
            setBusy(false);
        }
    }, [invoice, pdf, toast]);

    return { supported: canShareFiles(), busy, ready: readyFor !== null && readyFor === invoice, share };
}
