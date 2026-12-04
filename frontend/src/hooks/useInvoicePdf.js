import { useCallback, useRef, useState } from 'react';
import { openViewerTab, saveBlob } from '../pdf/saveBlob.js';
import { getNetworkStatus } from '../offline/network.js';
import useToast from './useToast.js';

export const PDF_ERROR_MESSAGE = "Couldn't create the PDF. Try again.";
export const PDF_NOT_SAVED_MESSAGE = "The PDF maker isn't saved on this device yet. Connect to the internet and try again.";
export const PDF_UNAVAILABLE_MESSAGE = 'Open this invoice once while online to create its PDF offline.';

/**
 * Null when the PDF can be made from this invoice, else the message to show next to the disabled button.
 * Everything the PDF prints is inside the Invoice the details screen already has (the API sends the agency and client
 * blocks with it, live for drafts and the issue-time copies otherwise), so any invoice the screen can show, online or
 * from the offline cache, can be printed. Only a missing or incomplete invoice is refused.
 */
export function pdfUnavailableReason(invoice) {
    if (!invoice || !invoice.billingMonth || !invoice.currency || !invoice.status) return PDF_UNAVAILABLE_MESSAGE;
    return null;
}

/** jsPDF is loaded only here, on the first tap, so it stays out of the main bundle (it is precached for offline). */
function loadPdfModule() {
    return import('../pdf/invoicePdf.js');
}

/**
 * The invoice PDF actions' logic (F-39 Download; F-40 Share reuses makePdf()).
 *   const pdf = useInvoicePdf(invoice);
 *   pdf.busy          true while a PDF is being made ("Preparing PDF…")
 *   pdf.download()    makes the PDF and saves it as "<number or DRAFT>-<client>-<YYYY-MM>.pdf"; errors become a toast
 *   pdf.makePdf()     resolves to { blob, fileName, logoIncluded } (throws on failure), for sharing
 *   pdf.unavailable   null, or why the PDF cannot be made (the button is disabled)
 */
export default function useInvoicePdf(invoice) {
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const running = useRef(false);

    const makePdf = useCallback(async () => {
        let mod;
        try {
            mod = await loadPdfModule();
        } catch (err) {
            const offline = !getNetworkStatus().online || (typeof navigator !== 'undefined' && navigator.onLine === false);
            const error = new Error(offline ? PDF_NOT_SAVED_MESSAGE : PDF_ERROR_MESSAGE, { cause: err });
            error.userMessage = error.message;
            throw error;
        }
        return mod.createInvoicePdf(invoice);
    }, [invoice]);

    const download = useCallback(async () => {
        if (running.current || pdfUnavailableReason(invoice)) return;
        running.current = true;
        setBusy(true);
        // Opened during the tap, so it is not blocked as a pop-up (only where a download link cannot work).
        const viewerTab = openViewerTab();
        try {
            const { blob, fileName } = await makePdf();
            saveBlob(blob, fileName, { viewerTab });
        } catch (err) {
            if (viewerTab) viewerTab.close();
            console.error('Invoice PDF failed', err);
            toast.show((err && err.userMessage) || PDF_ERROR_MESSAGE, { tone: 'danger', duration: 5000 });
        } finally {
            running.current = false;
            setBusy(false);
        }
    }, [invoice, makePdf, toast]);

    return { busy, download, makePdf, unavailable: pdfUnavailableReason(invoice) };
}
