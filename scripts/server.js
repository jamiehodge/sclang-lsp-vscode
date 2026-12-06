// The server release this extension bundles, and how to fetch it safely.
//
// server.json pins one sclang-lsp release and the SHA-256 of each platform's
// archive. Nothing is bundled that does not match its pin, and in a release
// nothing is bundled without the provenance sclang-lsp's own release workflow
// signed: built by that workflow, from that tag, on a GitHub-hosted runner.
// The pin is changed by `pnpm run update-server <version>`, which checks the
// same provenance before it writes a checksum down.

const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PIN = path.join(ROOT, 'server.json');
const CACHE = path.join(ROOT, '.cache', 'server');

function readPin() {
    return JSON.parse(fs.readFileSync(PIN, 'utf8'));
}

/** This machine as a VS Code platform target, e.g. `darwin-arm64`. */
function hostTarget() {
    return `${process.platform}-${process.arch}`;
}

function exeName(target) {
    return target.startsWith('win32-') ? 'sclang-lsp.exe' : 'sclang-lsp';
}

function sha256(file) {
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function releaseUrl(repository, version, asset) {
    return `https://github.com/${repository}/releases/download/v${version}/${asset}`;
}

async function download(url, dest) {
    const response = await fetch(url, { redirect: 'follow' });
    if (!response.ok) {
        throw new Error(`${url}: HTTP ${response.status}`);
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
}

/**
 * Check that `file` was built by sclang-lsp's release workflow from the tag
 * `v<version>`, on a GitHub-hosted runner. Uses the GitHub CLI, which fails
 * the process on any mismatch.
 */
function verifyProvenance(file, repository, version) {
    execFileSync(
        'gh',
        [
            'attestation', 'verify', file,
            '--repo', repository,
            '--signer-workflow', `${repository}/.github/workflows/release.yml`,
            '--source-ref', `refs/tags/v${version}`,
            '--deny-self-hosted-runners',
        ],
        { stdio: ['ignore', 'ignore', 'inherit'] },
    );
}

/**
 * The archive for `target`, downloaded once into .cache and checked against
 * its pinned checksum every time it is used.
 */
async function fetchArchive(pin, target, { provenance = false } = {}) {
    const entry = pin.targets[target];
    if (!entry) {
        throw new Error(`server.json has no entry for ${target}`);
    }
    const file = path.join(CACHE, `v${pin.version}`, entry.archive);
    if (!fs.existsSync(file) || sha256(file) !== entry.sha256) {
        await download(releaseUrl(pin.repository, pin.version, entry.archive), file);
    }
    const actual = sha256(file);
    if (actual !== entry.sha256) {
        fs.rmSync(file, { force: true });
        throw new Error(
            `${entry.archive} does not match server.json\n  pinned ${entry.sha256}\n  got    ${actual}`,
        );
    }
    if (provenance) {
        verifyProvenance(file, pin.repository, pin.version);
    }
    return file;
}

/**
 * Extract the server binary from `archive` into `dir`, with the GPL text that
 * has to travel with it, and nothing else.
 */
function extractBinary(archive, target, dir) {
    const exe = exeName(target);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    if (archive.endsWith('.zip')) {
        // bsdtar, which macOS and Windows ship as `tar`, reads zip files;
        // GNU tar on Linux does not, and unzip is there instead.
        try {
            execFileSync('unzip', ['-q', '-o', '-j', archive, exe, 'LICENSE', '-d', dir]);
        } catch {
            execFileSync('tar', ['-xf', archive, '--no-same-owner', '--no-same-permissions', '-C', dir, exe, 'LICENSE']);
        }
    } else {
        execFileSync('tar', ['-xzf', archive, '--no-same-owner', '--no-same-permissions', '-C', dir, exe, 'LICENSE']);
    }
    // Regular files only: a symlink in the archive would point the package at
    // whatever it names.
    for (const name of [exe, 'LICENSE']) {
        if (!fs.lstatSync(path.join(dir, name)).isFile()) {
            throw new Error(`${name} in ${path.basename(archive)} is not a regular file`);
        }
    }
    const binary = path.join(dir, exe);
    fs.chmodSync(binary, 0o755);
    return binary;
}

module.exports = {
    ROOT, PIN, readPin, hostTarget, exeName, sha256, releaseUrl, download,
    verifyProvenance, fetchArchive, extractBinary,
};
