# 03: Triage `npm ci` failing on Windows without a C++ toolchain

**Type:** follow-up

**What to investigate:** During ticket 01, `npm ci` failed in a fresh
worktree on Windows. Decide whether the documented setup should work there
without Visual Studio, and fix the setup or the documentation.

**Blocked by:** None.

**Status:** resolved

## Findings to triage

- `npm ci` (npm on Node.js 26.15.1, Windows 11) ran `node-gyp rebuild` for
  `better-sqlite3`, a dependency of `@mikro-orm/sqlite`, and failed because
  only Visual Studio 2017 Build Tools are installed, which node-gyp no longer
  supports on Node.js 22 or later.
- The installed `better-sqlite3` ships prebuilt binaries under `prebuilds/`
  and sets `"gypfile": false`, yet npm still ran the native build.
- `npm ci --ignore-scripts`, followed by `node node_modules/esbuild/install.js`
  (the only other dependency with an install script that applies on Windows),
  gave a working install: every check passed except the unrelated failure in
  ticket 02.
- `docs/development.md` tells contributors to run `npm ci` and does not
  mention this.

## Answer

The setup was missing a supported C++ toolchain. After Visual Studio 2022
Build Tools with the "Desktop development with C++" workload were installed,
`npm ci` succeeds on Windows without workarounds. `docs/development.md` now
lists the toolchain as a Windows requirement.
