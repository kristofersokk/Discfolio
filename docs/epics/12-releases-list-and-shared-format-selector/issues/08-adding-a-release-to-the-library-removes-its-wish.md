# 08: Adding a Release to the Library removes its wish

**Type:** implementation

**What to build:** When a collector adds a Release to the Library, any wish for that exact Release is removed from the Wishlist, so the same Release is never both owned and wanted (user decision, 2026-12-23). This replaces the glossary's "an edition or release can be on the wishlist and in the Library" for exact Releases. The rule holds wherever a Release is added to the Library: the Release row's Library button from ticket 04, and the collection dialog. A wish for a whole Edition, not an exact Release, is kept.

**Blocked by:** 04: Act on Releases from their rows.

**Status:** ready-for-agent

- [ ] Adding an exact Release to the Library removes the wish for that exact Release in the same save, on the server, so every path follows the rule.
- [ ] A wish for the Edition as a whole is kept.
- [ ] The Release row's buttons and the sidebar counts update without a reload.
- [ ] The glossary entries for **Wishlist** and **Library** state the rule.
- [ ] Tests: adding a wished Release to the Library from its row, and from the collection dialog, leaves it in the Library only. An Edition wish survives adding one of its Releases.
- [ ] Demo-mode screenshots of the row before and after, at desktop and mobile widths, recorded in the Answer.
