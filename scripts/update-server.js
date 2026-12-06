// Pin a new sclang-lsp release in server.json.
//
//     node scripts/update-server.js 0.14.0
//
// For every platform, downloads the release's archive and checks its signed
// provenance (built by sclang-lsp's release workflow from that tag, on a
// GitHub-hosted runner) and the release's own SHA256SUMS before it writes
// the checksum down. Needs the GitHub CLI. Commit the result in a pull
// request: the diff of server.json is the change to review.

const fs = require('fs');
const os = require('os');
const path = require('path');
const server = require('./server');

async function main() {
    const version = (process.argv[2] ?? '').replace(/^v/, '');
    if (!/^\d+\.\d+\.\d+$/.test(version)) {
        throw new Error('usage: node scripts/update-server.js <version>, e.g. 0.14.0');
    }
    const pin = server.readPin();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sclang-lsp-'));

    const sumsFile = path.join(tmp, 'SHA256SUMS');
    await server.download(server.releaseUrl(pin.repository, version, 'SHA256SUMS'), sumsFile);
    const sums = new Map(
        fs.readFileSync(sumsFile, 'utf8').trim().split('\n').map((line) => {
            const [hash, name] = line.trim().split(/\s+/);
            return [name, hash];
        }),
    );

    const targets = {};
    for (const [target, { archive }] of Object.entries(pin.targets)) {
        const file = path.join(tmp, archive);
        await server.download(server.releaseUrl(pin.repository, version, archive), file);
        server.verifyProvenance(file, pin.repository, version);
        const hash = server.sha256(file);
        if (sums.get(archive) !== hash) {
            throw new Error(`${archive}: checksum does not match the release's SHA256SUMS`);
        }
        targets[target] = { archive, sha256: hash };
        console.log(`${target}: ${archive} verified`);
    }

    fs.writeFileSync(server.PIN, JSON.stringify({ ...pin, version, targets }, null, 2) + '\n');
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log(`server.json now pins sclang-lsp ${version}`);
}

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
