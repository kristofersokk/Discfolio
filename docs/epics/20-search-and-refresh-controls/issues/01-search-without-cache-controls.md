# 01: Search without cache controls

**Type:** implementation

**What to build:** Search drops "Clear cached searches" and both "Refresh … results" buttons; submitting a query, even an unchanged one, fetches fresh results; a muted line says when the shown results were saved. Unused clear-cache code is removed.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Browser tests cover resubmitting an unchanged query and the saved line.
- [ ] No cache buttons remain.
- [ ] Screenshots at 1280 and 390 wide are attached to the Answer.
