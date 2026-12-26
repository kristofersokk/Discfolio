# 10: Unit test the Button press guard

**Type:** implementation

**What to build:** The Button press guard (a second press before React renders the button disabled is ignored) is only covered by browser tests. Add a fast test through the public props, for example with a DOM test environment, if one fits the project's test setup.

**Blocked by:** 03

**Status:** wontfix

- [ ] A double press on a pending Button runs its action once, tested without a browser.

## Comments

- 2026-12-26: Won't fix, decided in the follow-up triage. Browser tests already cover the press guard, and `node:test` has no DOM environment; adding one for a single test is not worth it.
