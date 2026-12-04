import { Download, Share2 } from 'lucide-react';
import { useEffect } from 'react';
import useInvoicePdf from '../../hooks/useInvoicePdf.js';
import useInvoicePdfShare from '../../hooks/useInvoicePdfShare.js';
import useOnlineStatus from '../../hooks/useOnlineStatus.js';
import { warmImage } from '../../pdf/loadImage.js';
import Button from '../ui/Button.jsx';

/**
 * The PDF actions in the invoice details header, for every status (P-09).
 *   - F-39 "Download PDF" (secondary; icon only on phones): makes the branded A4 PDF on the device and saves it as
 *     "<number or DRAFT>-<client>-<YYYY-MM>.pdf". While working it shows a spinner and "Preparing PDF…". A failure
 *     shows the toast "Couldn't create the PDF. Try again.".
 *   - Works offline: it only needs the Invoice on screen (also when read from the offline cache) and the PDF code,
 *     which the service worker precaches. The agency logo comes from the image cache when it was loaded before; this
 *     component loads it once whenever the screen opens online, so the PDF of any invoice opened online has it
 *     offline later. Without it the PDF is made without the logo, with no error.
 *   - Disabled, with the reason as its tooltip, only when the invoice data is incomplete (pdfUnavailableReason).
 *   - F-40 "Share PDF" (secondary, Share2 icon; icon only on phones, next to Download): shown only where the browser
 *     can share files (navigator.canShare with a PDF File: Chrome on Android); hidden elsewhere, Download stays. It
 *     shares the same PDF (pdf.makePdf()) with { files, title } (useInvoicePdfShare). When making the PDF outlasts
 *     the tap, the PDF is kept, the button turns primary ("Tap again to share") with an info toast, and the next tap
 *     shares it. Closing the share sheet shows nothing; other failures show the F-39 toast. Works offline like F-39.
 *   - Each button is disabled while the other is making a PDF.
 */
export default function InvoicePdfActions({ invoice }) {
    const { online } = useOnlineStatus();
    const pdf = useInvoicePdf(invoice);
    const logoUrl = invoice && invoice.agency ? invoice.agency.logoUrl : null;

    useEffect(() => {
        if (online && logoUrl) warmImage(logoUrl);
    }, [online, logoUrl]);

    const share = useInvoicePdfShare(invoice, pdf);
    const unavailable = Boolean(pdf.unavailable);

    const label = pdf.busy ? 'Preparing PDF…' : 'Download PDF';
    const shareLabel = share.busy ? 'Preparing PDF…' : share.ready ? 'Tap again to share' : 'Share PDF';
    return (
        <>
            <Button
                size="sm"
                variant="secondary"
                icon={Download}
                loading={pdf.busy}
                disabled={unavailable || share.busy}
                onClick={pdf.download}
                aria-label={label}
                title={pdf.unavailable || label}
            >
                <span className="sr-only sm:not-sr-only">{label}</span>
            </Button>
            {share.supported && (
                <Button
                    size="sm"
                    variant={share.ready ? 'primary' : 'secondary'}
                    icon={Share2}
                    loading={share.busy}
                    disabled={unavailable || pdf.busy}
                    onClick={share.share}
                    aria-label={shareLabel}
                    title={pdf.unavailable || shareLabel}
                >
                    <span className="sr-only sm:not-sr-only">{shareLabel}</span>
                </Button>
            )}
        </>
    );
}
