// Put the pinned server for this machine into server/, checked against its
// checksum: what F5 and the e2e test run, and what a package of this platform
// would bundle.
//
//     node scripts/fetch-server.js [target] [--provenance]
//     node scripts/fetch-server.js --all --provenance
//
// --all downloads and checks every pinned platform into the cache without
// unpacking any, so packaging afterwards needs no network and no token.

const path = require('path');
const server = require('./server');

async function main() {
    const args = process.argv.slice(2);
    const provenance = args.includes('--provenance');
    const pin = server.readPin();
    if (args.includes('--all')) {
        for (const target of Object.keys(pin.targets)) {
            await server.fetchArchive(pin, target, { provenance });
            console.log(`sclang-lsp ${pin.version} for ${target}: checked` + (provenance ? ', provenance verified' : ''));
        }
        return;
    }
    const target = args.find((a) => !a.startsWith('--')) ?? server.hostTarget();
    const archive = await server.fetchArchive(pin, target, { provenance });
    const binary = server.extractBinary(archive, target, path.join(server.ROOT, 'server'));
    console.log(`sclang-lsp ${pin.version} for ${target} -> ${path.relative(process.cwd(), binary)}`);
}

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
