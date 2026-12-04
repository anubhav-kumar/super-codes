'use strict';

/**
 * Vendors the npm dependencies of the common layer into libs/common/nodejs/node_modules.
 *
 * The deploy scripts never run npm install, and the Lambda runtime's bundled AWS SDK is not
 * guaranteed to contain @aws-sdk/lib-dynamodb or @aws-sdk/s3-request-presigner at a matching
 * version, so the layer ships its own copy. Run after changing "dependencies" in
 * libs/common/package.json, then commit the result:
 *
 *   cd backend/libs/common && npm run vendor
 *
 * Only the CommonJS build is kept (dist-es and dist-types are removed) to keep the layer small.
 * The layer's own code in nodejs/node_modules/common is never touched.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const LAYER_DIR = path.resolve(__dirname, '..', 'libs', 'common');
const TARGET = path.join(LAYER_DIR, 'nodejs', 'node_modules');
const OWN_PACKAGES = new Set(['common']);
const PRUNE_DIRS = new Set(['dist-es', 'dist-types']);

function prune(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const full = path.join(dir, entry.name);
        if (PRUNE_DIRS.has(entry.name)) fs.rmSync(full, { recursive: true, force: true });
        else prune(full);
    }
}

function main() {
    const { dependencies = {} } = JSON.parse(fs.readFileSync(path.join(LAYER_DIR, 'package.json'), 'utf8'));
    const specs = Object.entries(dependencies).map(([name, version]) => `${name}@${version}`);
    if (specs.length === 0) throw new Error('libs/common/package.json lists no dependencies');

    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'common-layer-'));
    try {
        fs.writeFileSync(path.join(work, 'package.json'), JSON.stringify({ name: 'vendor', private: true }));
        const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
        execFileSync(npm, ['install', '--omit=dev', '--no-audit', '--no-fund', '--no-package-lock', ...specs], {
            cwd: work,
            stdio: 'inherit',
        });
        const installed = path.join(work, 'node_modules');
        prune(installed);

        for (const entry of fs.readdirSync(TARGET)) {
            if (!OWN_PACKAGES.has(entry)) fs.rmSync(path.join(TARGET, entry), { recursive: true, force: true });
        }
        for (const entry of fs.readdirSync(installed)) {
            if (entry.startsWith('.')) continue;
            fs.cpSync(path.join(installed, entry), path.join(TARGET, entry), { recursive: true });
        }
        console.log(`Vendored ${specs.join(', ')} into ${path.relative(process.cwd(), TARGET) || TARGET}`);
    } finally {
        fs.rmSync(work, { recursive: true, force: true });
    }
}

main();
