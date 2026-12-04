'use strict';

/**
 * Body rules of the logo routes (F-07). Logo files: PNG or JPG, at most 2 MB, key prefix "agency/".
 */

const { string } = require('common/validate');
const { isFileKey } = require('common/s3');

const LOGO_PREFIX = 'agency';
const LOGO_CONTENT_TYPES = ['image/png', 'image/jpeg'];
const LOGO_MAX_BYTES = 2 * 1024 * 1024; // 2,097,152

/** File size in bytes: a JSON integer from 1 to 2 MB. */
function logoSize() {
    return (value, path, problems) => {
        if (value === undefined || value === null) {
            problems.push({ field: path, message: 'is required' });
            return null;
        }
        if (typeof value !== 'number' || !Number.isInteger(value)) {
            problems.push({ field: path, message: 'must be a whole number' });
            return undefined;
        }
        if (value < 1) {
            problems.push({ field: path, message: 'must be at least 1' });
            return undefined;
        }
        if (value > LOGO_MAX_BYTES) {
            problems.push({ field: path, message: 'must be at most 2 MB' });
            return undefined;
        }
        return value;
    };
}

/** 'image/png' or 'image/jpeg', exactly (after trimming). */
function logoContentType() {
    const base = string();
    return (value, path, problems) => {
        const before = problems.length;
        const s = base(value, path, problems);
        if (problems.length > before) return s;
        if (!LOGO_CONTENT_TYPES.includes(s)) {
            problems.push({ field: path, message: 'must be image/png or image/jpeg' });
            return undefined;
        }
        return s;
    };
}

/** POST /agency/logo-uploads */
const logoUploadBody = {
    fileName: string({ max: 200 }),
    contentType: logoContentType(),
    size: logoSize(),
};

/**
 * PUT /agency/logo: logoKey is a key from POST /agency/logo-uploads, or null (or blank) to remove.
 * The field must be present, so a body without it never clears the logo by accident.
 */
function logoKey() {
    const base = string({ optional: true });
    return (value, path, problems) => {
        if (value === undefined) {
            problems.push({ field: path, message: 'is required (send null to remove the logo)' });
            return undefined;
        }
        const before = problems.length;
        const key = base(value, path, problems);
        if (key === null || problems.length > before) return key;
        if (!isFileKey(key, LOGO_PREFIX)) {
            problems.push({ field: path, message: 'must be a key returned by POST /agency/logo-uploads' });
            return undefined;
        }
        return key;
    };
}

const logoBody = { logoKey: logoKey() };

module.exports = { LOGO_PREFIX, LOGO_CONTENT_TYPES, LOGO_MAX_BYTES, logoUploadBody, logoBody };
