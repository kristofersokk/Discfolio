# 06: Compare paths in one spelling in tests

**Type:** implementation

**What to build:** The rule to normalize paths before comparing them covers tests as well as hooks. On Windows a shell may spell the drive `c:` or `C:`, so a test that compares paths as plain text passes or fails by how it was started; `tests/browser-test-server.test.ts` failed a normal check that way in epic 28. The testing rules in the code conventions say to compare paths through `realpathSync.native`, and the Agent shells section of the development docs links there for tests. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] [Code](../../../conventions/code.md)'s testing rules state the rule, the reason and `realpathSync.native`.
- [x] [Agent shells](../../../development.md#agent-shells) keeps the rule for hooks and scripts that read command text, and links to the testing rule.
- [x] The normal tests pass when started from a `c:` path and from a `C:` path; any test that does not is fixed.

## Answer

The testing rules in [Code](../../../conventions/code.md#testing) say to pass
paths through `realpathSync.native` before comparing them, and
[Agent shells](../../../development.md#agent-shells) links there for tests.

On 2026-12-26 all 344 normal tests passed with `process.cwd()` spelled `c:`
(`npm run test:normal`) and `C:` (`npm run check:normal`), as logged in every
test file's process, so no test needed a fix. The `c:` run was started through
`cmd /c 'cd /d c:\...'`; PowerShell's `Set-Location` turned `c:` into `C:`.
