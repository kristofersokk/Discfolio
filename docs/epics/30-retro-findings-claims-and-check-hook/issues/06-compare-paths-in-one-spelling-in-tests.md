# 06: Compare paths in one spelling in tests

**Type:** implementation

**What to build:** The rule to normalize paths before comparing them covers tests as well as hooks. On Windows a shell may spell the drive `c:` or `C:`, so a test that compares paths as plain text passes or fails by how it was started; `tests/browser-test-server.test.ts` failed a normal check that way in epic 28. The testing rules in the code conventions say to compare paths through `realpathSync.native`, and the Agent shells section of the development docs links there for tests. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] [Code](../../../conventions/code.md)'s testing rules state the rule, the reason and `realpathSync.native`.
- [ ] [Agent shells](../../../development.md#agent-shells) keeps the rule for hooks and scripts that read command text, and links to the testing rule.
- [ ] The normal tests pass when started from a `c:` path and from a `C:` path; any test that does not is fixed.
