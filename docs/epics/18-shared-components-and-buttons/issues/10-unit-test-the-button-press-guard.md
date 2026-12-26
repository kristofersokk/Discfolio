# 10: Unit test the Button press guard

**Type:** implementation

**What to build:** The Button press guard (a second press before React renders the button disabled is ignored) is only covered by browser tests. Add a fast test through the public props, for example with a DOM test environment, if one fits the project's test setup.

**Blocked by:** 03

**Status:** needs-triage

- [ ] A double press on a pending Button runs its action once, tested without a browser.
