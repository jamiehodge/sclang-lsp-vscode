# Developing the extension

## The loop

With [pnpm](https://pnpm.io/installation) 12 installed:

```bash
pnpm install
pnpm run compile
pnpm run fetch-server
```

`fetch-server` downloads the language server release that `server.json` pins,
checks it against the pinned checksum, and unpacks it into `server/`. Add
`--provenance` to check its signed build provenance too, which needs the
[GitHub CLI](https://cli.github.com).

The extension is built with pnpm, not npm. `package.json` pins pnpm 12.22.0
and Node.js 24.22.0; if your Node differs, pnpm downloads the pinned one and
checks it against its locked checksum. npm refuses to run here at all.

pnpm is used for its supply-chain checks, set in `pnpm-workspace.yaml`. An
install fails if any of these holds:

- a version was published less than a week ago
- a package was published with less provenance than its earlier releases,
  which is what a release made with a stolen token looks like
- a dependency of a dependency comes from git or a tarball URL rather than
  the registry
- a dependency asks to run an install script nobody has reviewed

No dependency runs code when it is installed. A new one that wants to fails
the install until it is listed in `allowBuilds`, as allowed or denied.

Open this repository in VS Code and press <kbd>F5</kbd>. That launches an
Extension Development Host with the extension loaded; open any `.sc` or `.scd`
file in it.

Nothing needs configuring. The extension looks for the server first in
`server/`, then in a [sclang-lsp](https://github.com/jamiehodge/sclang-lsp)
checkout beside this one (`target/release`, then `target/debug`), and last on
`PATH`. To change the server and the extension together, clone the two side by
side, run `cargo build` in sclang-lsp, and delete `server/` here.

## Tests

```bash
pnpm test
```

Unit tests, no editor and no SuperCollider required. They cover the two pieces
of real logic: `block.ts`, which picks the region to evaluate out of a chain of
selection ranges, and `compile-errors.ts`, which reads sclang's error format.
That second fixture is output recorded from a real sclang rather than written
to match the regexes, because the format belongs to sclang and not to this
project.

```bash
pnpm run e2e
```

Two checks that need real processes. The first starts the server over
stdio and feeds its actual selection ranges through the same block picker, so
the chains the unit tests assert against are verified rather than assumed. The
second starts a real sclang, writes to its stdin and waits for the answer; it
skips when SuperCollider is not installed, which is why it is not part of
`pnpm test`.

## Two things the pipe imposes

Both were found by testing against a real sclang, and neither is visible from
inside the extension.

**`-i` decides whether sclang reads stdin at all.** It names the IDE, but under
any name except `none` sclang assumes an IDE is driving it on another channel
and never starts its terminal reader. Everything written to stdin is discarded
with no error, no prompt and nothing in the post window. Evaluation here *is*
stdin, so the name is `none` — which is also the honest answer, since this is
not the Qt IDE and provides none of its primitives.

This is why `e2e-sclang.js` takes its arguments from `src/launch.ts`, the same
module the extension uses. A test holding its own copy of them would assert its
own copy, and would have passed throughout the bug above.

**sclang reads a line at a time.** A multi-line region cannot go down the pipe
as written — it would be evaluated line by line and a block would never close.
Flattening it is worse, because the first `//` comment would swallow the rest.
So anything spanning more than one line is staged in a file and loaded, padded
with the blank lines above it so the line numbers in an error match the buffer
the user is looking at.

## Packaging

```bash
pnpm run package                 # this platform
pnpm run package --all           # all five
code --install-extension sclang-lsp-*.vsix
```

`pnpm run package` typechecks, bundles, and then, for each platform, unpacks
the pinned server into `server/` and calls `vsce package --target`. Run it
rather than `vsce package` directly: there is no `vscode:prepublish` script,
because vsce runs that through npm, which the pin above rules out. An installed
extension lives in `~/.vscode/extensions` with no checkout near it, so the
bundled server is the one it finds.

`scripts/package.js` takes `--local <binary>` to bundle a server you built
yourself instead, and `--ref <tag>` to point the README's relative links at
that tag, which the release workflow does.

## Moving the server pin

```bash
pnpm run update-server 0.14.0
```

This downloads every platform's archive from that sclang-lsp release, checks
each one's provenance and its line in the release's `SHA256SUMS`, and only
then rewrites `server.json`. Commit the result; the next release bundles it.
Dependabot doesn't touch `server.json`, so a new server never arrives
unreviewed.

## Two builds, and why

`tsc` and esbuild both turn `src/` into JavaScript, and both are wanted:

| | |
|---|---|
| `pnpm run compile` | `tsc` into `out/`. Typechecks, and is what the tests run against. |
| `pnpm run bundle` | esbuild into `dist/extension.js`. One file, which is what `main` points at and what ships. |

esbuild strips types without checking them, so it is never the only step:
`pnpm run package` runs `compile` first, and a type error fails the package
rather than being bundled past. The F5 task depends on `compile` for the same
reason.

Bundling is what keeps the `.vsix` to 13 files. `vscode-languageclient` and its
dependencies are 315 files of JavaScript that get inlined into the one, so
`.vscodeignore` drops `node_modules` entirely — nothing in the bundle requires
anything but Node builtins and `vscode`.

It is deliberately not minified. The saving is about 440 KB against a package
the 2.8 MB server binary already dominates, and the cost would be a stack trace
nobody can read in the one place — a user's log — where this extension has to
explain what sclang did.

`bundle:dev` adds a source map so F5 breakpoints land in the TypeScript. The
published bundle has none: the map is build output, `.vscodeignore` drops it,
and shipping the reference without the file would be a dangling
`sourceMappingURL`.

## Layout

| | |
|---|---|
| `extension.ts` | Activation, commands, and the language client |
| `sclang.ts` | The child process, the post window, and stdin |
| `launch.ts` | Finding sclang and the arguments to start it with |
| `region.ts` | Selection, else enclosing block, else current line |
| `block.ts` | Picking the block out of a chain of selection ranges |
| `compile-errors.ts` | Reading sclang's error format out of the stream |
| `diagnostics.ts` | Publishing those as editor diagnostics |

`launch.ts`, `block.ts` and `compile-errors.ts` import no editor API, so they
can be tested directly — which is the whole reason they are separate.
