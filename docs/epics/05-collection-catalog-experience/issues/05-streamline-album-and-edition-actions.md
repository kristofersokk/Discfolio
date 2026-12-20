# 05: Streamline Album and Edition actions

**Type:** implementation

**What to build:** Make common Album and Edition actions easy to find while keeping infrequent refresh and external-catalog actions out of the main workflow.

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] Place Add edition beside the Editions heading and give Edition cards consistent, balanced backgrounds, spacing, and responsive presentation while preserving existing Edition controls.
- [x] Put Album metadata refresh and Release refresh in the Album's three-dot menu as separately named actions, retaining their current availability and retry behavior.
- [x] Put external catalog actions in clearly labeled contextual menus for Artists, Albums, and Releases; open external destinations in a new tab while keeping in-app navigation direct.
- [x] Make an Edition menu list its associated Releases and available source links without implying that the Edition has its own catalog identity; show no source action if none is available.
- [x] Preserve keyboard, screen-reader, and small-screen operation, and update directly conflicting project guidance.
- [x] Add focused tests for action availability, refresh behavior, correct catalog destinations, and Edition menus with and without associated Releases.

## Answer

Implemented in commit `40a94f8`: Editions now have a nearby Add edition entry point and balanced responsive cards; Album refreshes and MusicBrainz source links are available from contextual menus, including only certain associated Release links on Edition menus. Focused policy and browser tests cover availability, destinations, and Edition associations. The latest integration branch was merged in `bc45078`.
