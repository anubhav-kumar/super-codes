/**
 * The single fetch wrapper (frontend-architecture.md section 6). Components never call fetch directly.
 *
 * request(path, options) -> { data, status, fromCache, fetchedAt }
 *   fromCache: true when the service worker served a cached copy (network failed or timed out)
 *   fetchedAt: ISO time the data was fetched from the server
 *   options.auth (default true): send `Authorization: Bearer <token>` when signed in. A 401 on such a
 *     request means the session is over (expired, revoked or deactivated): the token is dropped and the
 *     app shows sign-in. Sign-in and first setup pass `auth: false`, so their 401 is a normal error.
 * Throws ApiError { status, code, details, offline, body }. `offline: true` means the network was unreachable.
 *
 * requestAllPages(path, options) follows `nextToken` until it is null and returns
 *   { data: { items, nextToken: null }, fromCache, fetchedAt } (for lists searched on the device).
 *
 * uploadFile(uploadUrl, uploadHeaders, file, { onProgress, signal }) uploads app files straight to S3
 * (frontend-architecture.md section 15).
 */
import { API_BASE_URL } from '../config.js';
import { clearSession, getSession } from '../auth/session.js';
import { reportNetworkFailure, reportNetworkSuccess } from '../offline/network.js';

export class ApiError extends Error {
    constructor(message, { status = 0, code = null, details = null, offline = false, body = null } = {}) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.details = details;
        this.offline = offline;
        this.body = body;
    }
}

async function parseBody(res) {
    const text = await res.text();
    if (!text) return null;
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

/**
 * Our Lambdas answer `{ error: { code, message, details } }`. API Gateway's own errors
 * (unknown route, throttling, timeouts) answer `{ message }`. Anything else gets a generic message.
 */
function toApiError(res, data) {
    const err = data && typeof data === 'object' && data.error && typeof data.error === 'object' ? data.error : null;
    let message = (err && err.message) || (data && typeof data === 'object' && data.message) || null;
    if (!message) {
        message = res.status >= 500 ? 'Something went wrong. Try again.' : `Request failed with status ${res.status}`;
    }
    return new ApiError(message, {
        status: res.status,
        code: (err && err.code) || null,
        details: err && Array.isArray(err.details) ? err.details : null,
        body: data,
    });
}

export async function request(
    path,
    { method = 'GET', body, headers, cache, signal, idempotencyKey, trackConnectivity = true, auth = true } = {}
) {
    if (!API_BASE_URL) {
        throw new ApiError('API base URL is not configured (VITE_API_BASE_URL)', { status: 0 });
    }

    const init = {
        method,
        headers: { Accept: 'application/json', ...(headers || {}) },
        signal,
    };
    if (cache) init.cache = cache;
    if (body !== undefined) {
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body);
    }
    if (idempotencyKey) init.headers['Idempotency-Key'] = idempotencyKey;

    const session = auth ? getSession() : null;
    if (session) init.headers.Authorization = `Bearer ${session.token}`;

    let res;
    try {
        res = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, init);
    } catch (err) {
        if (err && err.name === 'AbortError') throw err;
        if (trackConnectivity) reportNetworkFailure();
        throw new ApiError('You are offline.', { offline: true });
    }

    const fromCache = res.headers.get('x-sw-cache') === 'hit';
    if (trackConnectivity) {
        if (fromCache) reportNetworkFailure();
        else reportNetworkSuccess();
    }

    const data = await parseBody(res);
    if (!res.ok) {
        // 401 from any route other than sign-in and setup (which use auth: false) means signed out.
        if (res.status === 401 && auth) clearSession('expired');
        throw toApiError(res, data);
    }

    const dateHeader = res.headers.get('date');
    const fetchedAt =
        res.headers.get('x-sw-fetched-at') || (dateHeader ? new Date(dateHeader).toISOString() : new Date().toISOString());

    return { data, status: res.status, fromCache, fetchedAt };
}

/**
 * GETs every page of a list route (`{ items, nextToken }`) and joins the items.
 * fromCache is true if any page came from the service worker cache; fetchedAt is the oldest page's time.
 */
export async function requestAllPages(path, options = {}) {
    const items = [];
    let nextToken = null;
    let fromCache = false;
    let fetchedAt = null;
    do {
        const sep = path.includes('?') ? '&' : '?';
        const pagePath = nextToken ? `${path}${sep}nextToken=${encodeURIComponent(nextToken)}` : path;
        const res = await request(pagePath, { ...options, method: 'GET' });
        const page = res.data || {};
        if (Array.isArray(page.items)) items.push(...page.items);
        nextToken = page.nextToken || null;
        fromCache = fromCache || res.fromCache;
        if (!fetchedAt || res.fetchedAt < fetchedAt) fetchedAt = res.fetchedAt;
    } while (nextToken);
    return { data: { items, nextToken: null }, status: 200, fromCache, fetchedAt };
}

/**
 * PUTs a file to a presigned S3 URL (frontend-architecture.md section 15.1, step 2).
 *
 * - Sends exactly `uploadHeaders`, no Authorization and no API base URL: the signature covers those headers.
 * - Skips Content-Length: browsers forbid setting it, and XHR sends the same value from the file.
 * - Uses XMLHttpRequest because fetch cannot report upload progress. onProgress gets 0..1.
 * - Resolves on 2xx. Rejects with ApiError({ status }) on 403 (expired URL or changed headers) and 412
 *   (key exists): ask the API for a new upload URL. Rejects with `offline: true` on a network error,
 *   and with an AbortError when `signal` aborts.
 * - Does not change the app's online state, because S3 is another host.
 */
export function uploadFile(uploadUrl, uploadHeaders, file, { onProgress, signal } = {}) {
    return new Promise((resolve, reject) => {
        if (signal && signal.aborted) {
            reject(new DOMException('Upload canceled', 'AbortError'));
            return;
        }
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', uploadUrl);
        for (const [name, value] of Object.entries(uploadHeaders || {})) {
            if (name.toLowerCase() === 'content-length') continue;
            xhr.setRequestHeader(name, String(value));
        }
        if (onProgress) {
            xhr.upload.onprogress = (event) => {
                if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
            };
        }
        const onAbort = () => xhr.abort();
        const done = () => {
            if (signal) signal.removeEventListener('abort', onAbort);
        };
        xhr.onload = () => {
            done();
            if (xhr.status >= 200 && xhr.status < 300) {
                if (onProgress) onProgress(1);
                resolve({ status: xhr.status });
                return;
            }
            const message =
                xhr.status === 403
                    ? 'The upload link expired. Try again.'
                    : xhr.status === 412
                      ? 'This upload link was already used. Try again.'
                      : 'Upload failed. Try again.';
            reject(new ApiError(message, { status: xhr.status }));
        };
        xhr.onerror = () => {
            done();
            reject(new ApiError('Upload failed. Check your connection and try again.', { offline: true }));
        };
        xhr.onabort = () => {
            done();
            reject(new DOMException('Upload canceled', 'AbortError'));
        };
        if (signal) signal.addEventListener('abort', onAbort);
        xhr.send(file);
    });
}

export const client = { request, requestAllPages, uploadFile };
export default client;
