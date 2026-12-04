/**
 * Sharing a generated PDF through the system share sheet (F-40). No jsPDF here, so this stays in the main bundle.
 *
 * Support is checked with navigator.canShare({ files }) on a tiny PDF File: true in Chrome on Android, false or
 * missing on most desktop browsers, Firefox and older browsers, where the Share action is hidden.
 *
 * The share data is { files, title } only. `text` and `url` are left out on purpose: some Android apps take the text
 * and drop the attachment when both are present. `title` becomes the subject in mail apps; chat apps send the file
 * alone, and its name already says the invoice number, client and month.
 */

let supported;

/** True when this browser can share PDF files. Checked once (the answer does not change while the page is open). */
export function canShareFiles() {
    if (supported !== undefined) return supported;
    supported = false;
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && typeof File === 'function') {
            supported = navigator.canShare({ files: [new File([], 'x.pdf', { type: 'application/pdf' })] }) === true;
        }
    } catch {
        supported = false;
    }
    return supported;
}

/**
 * False when the tap that started the work has expired (navigator.share would fail with NotAllowedError).
 * Browsers without navigator.userActivation are assumed active, and share() tells us otherwise.
 */
export function hasUserActivation() {
    if (typeof navigator === 'undefined' || !navigator.userActivation) return true;
    return navigator.userActivation.isActive;
}

/** "Invoice INV-1042 – Acme Logistics", or "Draft invoice – Acme Logistics" before issue. */
export function shareTitle(invoice) {
    const what = invoice && invoice.invoiceNumber ? `Invoice ${invoice.invoiceNumber}` : 'Draft invoice';
    const client = invoice && (invoice.clientName || (invoice.client && invoice.client.companyName));
    return client ? `${what} – ${client}` : what;
}

/** Opens the share sheet. Resolves when shared; rejects with AbortError when the user closes the sheet. */
export function sharePdfFile(file, title) {
    return navigator.share({ files: [file], title });
}
