// Package the extension: one .vsix per platform, each with the server from
// the release server.json pins.
//
//     node scripts/package.js                     this machine's platform
//     node scripts/package.js linux-x64 win32-x64 the platforms named
//     node scripts/package.js --all               every pinned platform
//
//     --provenance       also require the server's signed provenance (release)
//     --ref <ref>        rewrite the README's links against this git ref
//     --local <binary>   bundle this server build instead, to try a change
//                        to the server before it is released; one platform
//     --out <dir>        where to write the .vsix files (default: .)
//
// Run `pnpm run compile && pnpm run bundle` first, or `pnpm run package`,
// which does. vsce refuses to package without dist/extension.js.

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const server = require('./server');

function parse(argv) {
    const opts = { targets: [], all: false, provenance: false, ref: undefined, local: undefined, out: '.' };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--all') opts.all = true;
        else if (arg === '--provenance') opts.provenance = true;
        else if (arg === '--ref') opts.ref = argv[++i];
        else if (arg === '--local') opts.local = argv[++i];
        else if (arg === '--out') opts.out = argv[++i];
        else if (arg.startsWith('--')) throw new Error(`unknown option ${arg}`);
        else opts.targets.push(arg);
    }
    return opts;
}

// Run vsce's own entry point with this Node, rather than the .cmd shim, which
// on Windows needs a shell that would read `&` or `|` in an argument.
function vsce(args) {
    const entry = path.join(server.ROOT, 'node_modules', '@vscode', 'vsce', 'vsce');
    execFileSync(process.execPath, [entry, ...args], { cwd: server.ROOT, stdio: 'inherit' });
}

async function main() {
    const opts = parse(process.argv.slice(2));
    const pin = server.readPin();
    const targets = opts.all ? Object.keys(pin.targets) : opts.targets.length ? opts.targets : [server.hostTarget()];
    if (opts.local && targets.length !== 1) {
        throw new Error('--local bundles one binary, so it packages one platform');
    }

    const { url } = require(path.join(server.ROOT, 'package.json')).repository;
    const repo = url.replace(/\.git$/, '');
    const out = path.resolve(opts.out);
    fs.mkdirSync(out, { recursive: true });
    const dir = path.join(server.ROOT, 'server');

    for (const target of targets) {
        if (opts.local) {
            fs.rmSync(dir, { recursive: true, force: true });
            fs.mkdirSync(dir, { recursive: true });
            fs.copyFileSync(opts.local, path.join(dir, server.exeName(target)));
            fs.chmodSync(path.join(dir, server.exeName(target)), 0o755);
            console.log(`${target}: bundling local build ${opts.local}`);
        } else {
            const archive = await server.fetchArchive(pin, target, { provenance: opts.provenance });
            server.extractBinary(archive, target, dir);
            console.log(
                `${target}: bundling sclang-lsp ${pin.version}, checksum matches` +
                    (opts.provenance ? ', provenance verified' : ''),
            );
        }

        const args = ['package', '--no-dependencies', '--target', target, '--out', path.join(out, `sclang-lsp-${target}.vsix`)];
        if (opts.ref) {
            // The store page should link to the files as they were at this
            // release, not as they are on the default branch later.
            args.push('--baseContentUrl', `${repo}/blob/${opts.ref}/`, '--baseImagesUrl', `${repo}/raw/${opts.ref}/`);
        }
        vsce(args);
    }
}

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
