# 11: Check that dependencies match the lockfile

**Type:** implementation

**What to build:** The work of [34/09](../../34-retro-findings-one-check-and-agent-conventions/issues/09-check-that-dependencies-match-the-lockfile.md). `.githooks/pre-commit`, which `pre-merge-commit` calls, checks only that an install exists. After a merge that changes a dependency, the checks run against the old packages. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The hook compares the packages in `package-lock.json` with those in `node_modules/.package-lock.json`, the record npm writes after an install, and refuses the commit when they differ. The message says to run `npm ci`.
- [x] Optional packages that npm skipped, such as those for another platform, do not count as a difference.
- [x] The comparison starts no npm process and does not slow a commit noticeably.
- [x] Tests cover a match, a missing package, a different version and a skipped optional package.

## Answer

`.githooks/pre-commit` runs `scripts/installed-packages.mjs` before the quick check. It compares the versions of the packages in the two lockfiles and names up to five differences.

- Only versions are compared. A real install here records `hasInstallScript` for `better-sqlite3`, which `package-lock.json` lacks, so comparing whole entries would refuse every commit.
- Every missing package that the lockfile marks as optional is allowed, whatever its platform: npm also skips `tslib` and `@emnapi/runtime`, which name none. An optional package that is installed in another version is refused.
- A package that is installed but no longer in the lockfile is refused too, also one added with `npm install --no-save`.
- It takes about 0.1 seconds and starts no npm process.

Checked against real installs: this worktree's on Windows, and a new `npm ci` in WSL through `npm run test:linux`. One test compares the install it runs on, so CI checks its own too. An older `package-lock.json` from the history was refused with this install.

Seen failing first in `tests/installed-packages.test.ts`: the tests of a missing package, a different version, a removed package and a long list, which got no refusal. In `tests/git-hooks.test.ts`: the commit and the merge with outdated dependencies, which were made. The tests of a match and of a skipped optional package passed from the start, against a stand-in that never refuses.

The first full check failed in `tests/artwork.test.ts`, which this ticket does not touch otherwise: it allowed 2.5 seconds for a step with a time limit of 1.5 seconds, too little on a busy machine. It now allows 7, and still fails when the step gets the 8 seconds of the Album's cover.
