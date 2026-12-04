'use strict';

const { handler, http } = require('common');
const { validate } = require('common/validate');
const { buildFileKey, createUploadUrl, fileUrl } = require('common/s3');
const { LOGO_PREFIX, logoUploadBody } = require('../validators/logo');

/**
 * POST /agency/logo-uploads
 * Body: { fileName: 1-200 chars, contentType: 'image/png' | 'image/jpeg', size: integer 1-2097152 }
 * 201 { key, uploadUrl, uploadHeaders, url }
 * 400 VALIDATION_FAILED
 *
 * The key is built by the server under agency/. The URL is valid 15 minutes and signs Content-Type,
 * Content-Length (= size), Cache-Control and If-None-Match: *. A browser that leaves Content-Length
 * out of the headers it sets still sends the real file length, which matches when size is the file's size.
 * Nothing is stored here; PUT /agency/logo stores the key after the upload succeeded.
 */
module.exports.handler = handler.wrap(async ({ body }) => {
    const input = validate(body, logoUploadBody);
    const key = buildFileKey(LOGO_PREFIX, input.fileName);
    const { uploadUrl, uploadHeaders } = await createUploadUrl({ key, contentType: input.contentType, size: input.size });
    return http.created({ key, uploadUrl, uploadHeaders, url: fileUrl(key) }, { 'Cache-Control': 'no-store' });
});
