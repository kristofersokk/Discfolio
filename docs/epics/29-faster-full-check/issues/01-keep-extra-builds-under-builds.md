# 01: Keep extra builds under .builds

**Type:** implementation

**What to build:** Every Next build other than `.next` lives under `.builds/<name>`, so the project root holds only `.next`. `DISCFOLIO_NEXT_DIST_DIR` takes a build name, which `next.config.ts` turns into `.builds/<name>`; demo mode, the browser test server, the test setup and the component gallery test pass names. `.gitignore` and `tsconfig.isolated.json` cover `.builds/` with one pattern each, and the development docs name it. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A build name maps to `.builds/<name>`; a path or a name other than lowercase letters and hyphens is refused, tested through the Next config.
- [ ] Demo mode builds into `.builds/demo`, browser tests into `.builds/test`, and the component gallery test into its own names under `.builds/`.
- [ ] `.gitignore` and `tsconfig.isolated.json` each have one `.builds/` pattern in place of the four `.next-*` entries.
- [ ] The root `.next-demo`, `.next-test`, `.next-gallery` and `.next-prod` folders are deleted in the worktree, and the Answer gives the user the one-line command to delete them in the main folder.
- [ ] `npm run demo` still starts, and the browser and demo tests pass.
