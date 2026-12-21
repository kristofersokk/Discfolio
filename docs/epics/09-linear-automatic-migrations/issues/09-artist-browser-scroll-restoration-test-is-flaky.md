# 09: Artist browser scroll-restoration test is flaky

**Type:** follow-up

Found while checking 02. `tests/artist-browser.test.ts` ("unified search
finds Artists and preserves browser search behavior") times out about half the
time at its second scroll-restoration check (around line 1067), after clicking
**Back** while the saved-status requests are held. It fails the same way on
the integration branch before 02 (2 of 3 runs there, 4 of 7 runs with 02), so
the squash did not cause it.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Find why the Discography card does not return to its old position, and
      make the test, or the scroll restoration, deterministic.
