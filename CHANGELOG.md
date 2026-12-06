# Changelog

Notable changes to the VS Code extension, newest first. The language server
it bundles has [its own changelog](https://github.com/jamiehodge/sclang-lsp/blob/master/CHANGELOG.md),
which also holds this extension's history up to 0.13.0, when the two shared a
repository.

<!--
Links here are absolute. This file is also the extension's changelog on the
VS Code Marketplace and Open VSX, where a relative link has nothing to resolve
against.
-->

## [0.15.0] — 2026-12-06

### Changed

- **Bundles [sclang-lsp 0.15.0](https://github.com/jamiehodge/sclang-lsp/releases/tag/v0.15.0)**,
  which upgrades its protocol libraries. The one change you might see: a
  file whose path holds `^`, `|`, `[`, `]` or `\` now has those characters
  encoded in its URI.
- **Needs VS Code 1.91 or later**, up from 1.75. Version 12 of the language
  client, which this release moves to, needs it; 1.91 came out in June 2024.

## [0.14.0] — 2026-12-06

### Changed

- **Bundles [sclang-lsp 0.14.0](https://github.com/jamiehodge/sclang-lsp/releases/tag/v0.14.0)**,
  whose changes include matching completions by word, ignoring case
  (`lowpass` finds `BLowPass4`), and fixes for crashes a crafted file could
  cause.
- **Safer with untrusted code.** The extension stays off in Restricted Mode,
  and the settings that choose a program to run (`server.path`,
  `sclang.path` and `sclang.args`) are read from user settings only, so a
  repository's `.vscode/settings.json` cannot pick them. Multi-line regions
  are staged in a private temporary directory rather than at a predictable
  path in the shared one, and a relative `PATH` entry is never searched.
- **MIT licensed.** The extension's own code is now MIT. The language server
  it bundles stays GPL-3.0-or-later, and each package carries the server's
  licence beside the binary, in `server/LICENSE`.
- **A repository of its own.** The extension moved here from `editors/vscode`
  in [sclang-lsp](https://github.com/jamiehodge/sclang-lsp), with its history.
  It no longer builds the server: it bundles a released one, pinned by
  version and checksum in `server.json`, and a release checks that each
  server binary was built by sclang-lsp's own release workflow before
  bundling it.
- **Published to the VS Code Marketplace and Open VSX**, by trusted
  publishing: no stored token, and each package's provenance checked before
  it is sent.
- **Built with pnpm**, which refuses releases less than a week old, packages
  published with less provenance than their earlier versions, git and tarball
  sub-dependencies, and unreviewed install scripts.
