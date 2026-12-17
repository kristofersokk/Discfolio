# 05: Streamline Album and Edition actions

**Type:** implementation

**What to build:** Make common Album and Edition actions easy to find while keeping infrequent refresh and external-catalog actions out of the main workflow.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Place Add edition beside the Editions heading and give Edition cards consistent, balanced backgrounds, spacing, and responsive presentation while preserving existing Edition controls.
- [ ] Put Album metadata refresh and Release refresh in the Album's three-dot menu as separately named actions, retaining their current availability and retry behavior.
- [ ] Put external catalog actions in clearly labeled contextual menus for Artists, Albums, and Releases; open external destinations in a new tab while keeping in-app navigation direct.
- [ ] Make an Edition menu list its associated Releases and available source links without implying that the Edition has its own catalog identity; show no source action if none is available.
- [ ] Preserve keyboard, screen-reader, and small-screen operation, and update directly conflicting project guidance.
- [ ] Add focused tests for action availability, refresh behavior, correct catalog destinations, and Edition menus with and without associated Releases.
