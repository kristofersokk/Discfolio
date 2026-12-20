# 02: Prototype Releases list variants for the user to choose from

**Type:** prototype

**What to build:** Two or three throwaway Releases-list variants, grouped by derived Edition, running in demo mode with real-looking data, with Playwright screenshots of each at desktop and mobile widths. The user picks one; the choice and screenshots are recorded in this epic.

**Blocked by:** 01: Share the format selector with the Library and Wishlist, and require UI review.

**Status:** ready-for-agent

- [ ] Build two or three distinct variants that differ meaningfully in how rows show distinguishing details (Format and disc count, country or region, year, label and catalog number, disambiguation) and how Edition groups are presented.
- [ ] Capture desktop and mobile screenshots of each in demo mode and save them in the epic directory.
- [ ] Present the screenshots to the user and stop for their choice; the user's choice is a product decision, not the agent's.
- [ ] Record the chosen variant, the reason and the screenshots in the Answer and in the map's Decisions-so-far.
- [ ] Prototype code is not merged to the integration branch; only the screenshots and the decision are.
