# 03: Demo record and screenshot command

**Type:** implementation

**What to build:** `npm run demo` writes `.scratch/demo.json` (URL and process ID) and `npm run demo -- --stop` stops that process tree; `npm run shot -- --url … --selector … --widths 1280,390 --out …` takes cropped screenshots outlined in red, reusing a running demo or starting one.

**Blocked by:** None

**Status:** resolved

- [x] `.scratch/demo.json` is removed when the demo stops.
- [x] `npm run shot` accepts several selectors and an optional outline selector, and writes one file per width.
- [x] The design-round rule in the conventions points to `npm run shot`.

## Answer

- `scripts/demo-record.mjs` (shared helpers) and `scripts/demo-mode.mjs`:
  once ready, the demo writes `.scratch/demo.json` (`url`, `pid`, and its
  temporary directory) and removes it on every exit. `npm run demo -- --stop`
  kills the process tree (`taskkill /T /F` on Windows, SIGTERM elsewhere),
  removes the record, and reports when nothing is recorded or the process is
  already gone. Starting a demo while one is running prints its URL instead.
- `scripts/shot.mjs` (`npm run shot`): `--url` (relative to the running demo, or
  absolute), repeatable `--selector`, `--outline` (default: the selectors),
  `--widths` (default 1280,390), `--out` prefix, `--wait`, `--timeout`. It
  starts a demo in the background if none runs and leaves it running. It
  writes `<out>-<width>.png`, cropped to the union of the selectors plus
  padding, with a red outline.
- Argument parsing (`parseShotArgs`) is unit tested in
  `tests/shot-args.test.ts`; the rest was verified by hand against the demo.
- All child processes pass `windowsHide: true`; a convention records this.
