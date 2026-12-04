/**
 * The agency logo for the PDF.
 *
 * The logo is loaded as an <img crossOrigin="anonymous">, the same way FileImage shows it everywhere else. Such a
 * request goes through the service worker's "images" cache (CacheFirst), so a logo seen before on this device also
 * loads offline. The files CloudFront answers with "Access-Control-Allow-Origin: *", so the image can be drawn on a
 * canvas and read back as PNG. Any failure (never loaded and offline, CORS, a broken file, a timeout) gives null and
 * the PDF is made without the logo.
 */

const MAX_SIDE_PX = 800; // enough for 40 x 20 mm at ~500 dpi, keeps the PDF small
const TIMEOUT_MS = 8000;

function loadImg(url, timeoutMs) {
    return new Promise((resolve) => {
        const img = new Image();
        let done = false;
        const finish = (value) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            img.onload = null;
            img.onerror = null;
            resolve(value);
        };
        const timer = setTimeout(() => finish(null), timeoutMs);
        img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        img.onload = () => finish(img);
        img.onerror = () => finish(null);
        img.src = url;
    });
}

/**
 * Logo URL -> { dataUrl: 'data:image/png;base64,…', width, height } (pixels), or null.
 * Never throws.
 */
export async function loadImageAsPng(url, { timeoutMs = TIMEOUT_MS } = {}) {
    if (!url) return null;
    try {
        const img = await loadImg(url, timeoutMs);
        if (!img || !img.naturalWidth || !img.naturalHeight) return null;
        const scale = Math.min(1, MAX_SIDE_PX / Math.max(img.naturalWidth, img.naturalHeight));
        const width = Math.max(1, Math.round(img.naturalWidth * scale));
        const height = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0, width, height);
        // Throws a SecurityError if the canvas is tainted (no CORS headers on the response).
        const dataUrl = canvas.toDataURL('image/png');
        if (!dataUrl || !dataUrl.startsWith('data:image/png')) return null;
        return { dataUrl, width, height };
    } catch {
        return null;
    }
}

/**
 * Loads the logo once in CORS mode so the service worker keeps it in its image cache, and the PDF of this invoice
 * can show it offline later. Fire and forget.
 */
export function warmImage(url) {
    if (!url || typeof Image === 'undefined') return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.src = url;
}
