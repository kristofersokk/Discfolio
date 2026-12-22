# 02: Prototype Releases list variants for the user to choose from

**Type:** prototype

**What to build:** Two or three throwaway Releases-list variants, grouped by derived Edition, running in demo mode with real-looking data, with Playwright screenshots of each at desktop and mobile widths. The user chooses and gives feedback over as many rounds as needed, per the visual design rule in the conventions, until they like the design and have no further suggestions; the final choice and screenshots are recorded in this epic.

**Blocked by:** 01: Share the format selector with the Library and Wishlist, and require UI review.

**Status:** ready-for-agent

- [ ] Build two or three distinct variants as throwaway prototypes, per the visual design rule in the conventions. They differ meaningfully in the styling of the list and of each Release item (cards versus rows, surface and border weight, spacing and density, artwork size, states, phone layout) and in how Edition groups frame their items. Item contents stay as they are: badge, detail chips with the Edition chip, metadata lines and the Release menu. No variant puts a thin-bordered item inside a thin-bordered container (see the spec).
- [ ] Capture desktop and mobile screenshots of each in demo mode, cropped to the list and outlined where it changed, and save them in the epic directory.
- [ ] Present the screenshots to the user for their choice and feedback, revise or produce new candidates, and repeat until the user has no further suggestions.
- [ ] Record the final design, the feedback from each round and the final screenshots in the Answer and in the map's Decisions-so-far.
- [ ] Prototype code is not merged to the integration branch; only the screenshots and the decision are.
