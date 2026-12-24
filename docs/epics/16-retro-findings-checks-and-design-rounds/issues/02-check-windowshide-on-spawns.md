# 02: Check windowsHide on spawns

**Type:** implementation

**What to build:** A check in `npm run check` fails when a `spawn`, `spawnSync`, `execFile`, `execFileSync` or `fork` call in `scripts/` or `tests/` lacks `windowsHide: true`, naming the file and line. Includes the fixes from [14/05](../../14-agent-workflow-and-checks/issues/05-hide-console-windows-for-the-remaining-spawns.md); resolve 14/05 with this ticket.

**Blocked by:** None

**Status:** resolved

- [x] The check passes on the repo and fails on a fixture without the option.
- [x] 14/05 is resolved.

## Answer

- `scripts/windowshide-check.mjs` (`npm run windowshide:check`, part of `npm run check` as a fast check) scans `scripts/` and `tests/` for `spawn`, `spawnSync`, `execFile`, `execFileSync` and `fork` calls without `windowsHide: true`, and for `promisify(execFile)`-style wrappers, which cannot pass it. It prints `file:line`. Method calls such as `orm.em.fork()` are ignored; the check's own file and test are skipped because they quote the calls.
- Tested in `tests/windowshide-check.test.ts`, including a fixture directory that fails and then passes.
- Fixed every missing call, including the ones 14/05 listed, found by the check (also the notification spawns in `scripts/attention-signal.mjs`, and many `tests/` spawns). `tests/musicbrainz-openapi.test.ts` wraps `execFile` itself instead of promisifying it.
- Conventions and CLAUDE.md mention the check.
