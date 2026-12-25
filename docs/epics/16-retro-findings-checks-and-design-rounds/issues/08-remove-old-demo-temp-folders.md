# 08: Remove old demo temp folders

**Type:** implementation

**What to build:** `npm run demo` removes `discfolio-demo-*` temp folders older than a day when it starts, skipping the folder of a running recorded demo.

**Blocked by:** None

**Status:** resolved

- [x] Old folders are removed and a running demo's folder is kept; tested against a temp fixture.

## Answer

- `scripts/demo-cleanup.mjs` (`removeOldDemoFolders`) deletes `discfolio-demo-*` folders in the temp directory last modified over a day ago, except an optional `keep` folder. `scripts/demo-mode.mjs` calls it at start, after the check for a running demo (so a running demo of this checkout is never reached, and a live one exits earlier).
- Tested in `tests/demo-cleanup.test.ts` against a temp fixture (old, new, kept and unrelated folders).
- Each demo writes its process id to `demo.pid` in its temp folder; cleanup keeps old folders whose `demo.pid` names a running process, so a demo of another checkout running for over a day keeps its folder. Documented in `docs/development.md`.
- Review fixes: the cross-checkout limit the first Answer described is fixed by `demo.pid` (above), tested in `tests/demo-cleanup.test.ts`.
