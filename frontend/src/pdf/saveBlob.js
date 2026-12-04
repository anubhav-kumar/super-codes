/**
 * Saving a generated file on the device.
 *
 * Normal path (Chrome on Android, desktop browsers, Safari on iOS 13+): an object URL and a temporary
 * <a download="…"> click. The URL is revoked a little later (revoking at once can cancel the download).
 *
 * Fallback (browsers without the download attribute, and iOS home-screen apps, where a download link does nothing):
 * the PDF opens in a new tab, where the browser's viewer offers Share / Save to Files. A tab opened after the PDF is
 * built would be blocked as a pop-up, so the caller opens it during the tap with openViewerTab() and passes it in.
 */

const REVOKE_AFTER_MS = 60 * 1000;

function isIos() {
    if (typeof navigator === 'undefined') return false;
    return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** True when a download link will not work here and the PDF should open in a tab instead. */
export function needsViewerTab() {
    if (typeof document === 'undefined') return false;
    const noDownloadAttr = !('download' in document.createElement('a'));
    const iosHomeScreen = isIos() && (navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches);
    return noDownloadAttr || iosHomeScreen;
}

/** Call synchronously inside the tap handler. Returns a blank tab, or null when not needed or blocked. */
export function openViewerTab() {
    if (!needsViewerTab()) return null;
    try {
        return window.open('', '_blank');
    } catch {
        return null;
    }
}

/**
 * Saves `blob` as `fileName`. `viewerTab` is the tab from openViewerTab() (or null).
 * Never throws for the download itself; returns 'downloaded' or 'opened'.
 */
export function saveBlob(blob, fileName, { viewerTab = null } = {}) {
    const url = URL.createObjectURL(blob);
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);

    if (viewerTab && !viewerTab.closed) {
        viewerTab.location.href = url;
        return 'opened';
    }

    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return 'downloaded';
}
