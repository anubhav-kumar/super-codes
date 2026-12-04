/** Browser-side checks for app files (frontend-architecture.md section 15.1). The backend validates again. */

export const IMAGE_TYPES = ['image/png', 'image/jpeg'];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB = 2,097,152 bytes, same limit as the backend

/** 3565158 -> "3.4 MB". */
export function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round((bytes / 1024) * 10) / 10} KB`;
    return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
}

/**
 * Returns the message to show, or null when the file can be uploaded.
 *   checkFile(file, { types: IMAGE_TYPES, maxBytes: MAX_IMAGE_BYTES })
 *   -> "Choose a PNG or JPG image." / "This file is 3.4 MB. Choose an image up to 2 MB."
 */
export function checkFile(
    file,
    { types = IMAGE_TYPES, maxBytes = MAX_IMAGE_BYTES, typeMessage = 'Choose a PNG or JPG image.', noun = 'an image' } = {}
) {
    if (!file) return 'Choose a file.';
    if (types && !types.includes(file.type)) return typeMessage;
    if (maxBytes && file.size > maxBytes) {
        return `This file is ${formatBytes(file.size)}. Choose ${noun} up to ${formatBytes(maxBytes)}.`;
    }
    if (file.size === 0) return 'This file is empty. Choose another file.';
    return null;
}
