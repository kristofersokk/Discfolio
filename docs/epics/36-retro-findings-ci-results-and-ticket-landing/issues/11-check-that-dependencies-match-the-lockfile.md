# 11: Check that dependencies match the lockfile

**Type:** implementation

**What to build:** The work of [34/09](../../34-retro-findings-one-check-and-agent-conventions/issues/09-check-that-dependencies-match-the-lockfile.md). `.githooks/pre-commit`, which `pre-merge-commit` calls, checks only that an install exists. After a merge that changes a dependency, the checks run against the old packages. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The hook compares the packages in `package-lock.json` with those in `node_modules/.package-lock.json`, the record npm writes after an install, and refuses the commit when they differ. The message says to run `npm ci`.
- [ ] Optional packages that npm skipped, such as those for another platform, do not count as a difference.
- [ ] The comparison starts no npm process and does not slow a commit noticeably.
- [ ] Tests cover a match, a missing package, a different version and a skipped optional package.
