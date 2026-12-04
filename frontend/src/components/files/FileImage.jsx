import { ImageOff } from 'lucide-react';
import { useState } from 'react';

/**
 * Shows an app file image from the `url` in an API response (never a URL built on the device).
 * Always loads with crossOrigin="anonymous", so the cached copy can later be drawn on a canvas
 * (the P-09 PDF logo), and lazily inside a fixed aspect box so lists do not jump.
 * `aspect` is a CSS aspect-ratio such as "2 / 1". Shows a placeholder when the image fails.
 */
export default function FileImage({ url, alt = '', className = '', aspect = '2 / 1', fit = 'object-contain' }) {
    const [failedUrl, setFailedUrl] = useState(null);
    const failed = !url || failedUrl === url;
    return (
        <div className={`relative overflow-hidden ${className}`} style={aspect ? { aspectRatio: aspect } : undefined}>
            {failed ? (
                <div className="flex h-full w-full items-center justify-center text-ink-muted" role="img" aria-label={alt || 'No image'}>
                    <ImageOff aria-hidden="true" className="h-6 w-6" />
                </div>
            ) : (
                <img
                    key={url}
                    src={url}
                    alt={alt}
                    crossOrigin="anonymous"
                    loading="lazy"
                    decoding="async"
                    onError={() => setFailedUrl(url)}
                    className={`h-full w-full ${fit}`}
                />
            )}
        </div>
    );
}
