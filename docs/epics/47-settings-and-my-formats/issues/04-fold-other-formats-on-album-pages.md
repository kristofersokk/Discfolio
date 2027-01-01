# 04: Fold other Formats on Album pages

**Type:** implementation

**What to build:** An Album page folds Releases and Editions that have none of My formats behind "Show other formats". Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] Only Releases with a known Format and none of My formats are folded. One of several Formats stays when one of them is chosen.
- [ ] A Release that is owned or wished for is never folded, and neither is its Edition.
- [ ] An Edition is folded when all its Releases are. Its heart and Library button work when it is unfolded.
- [ ] The control says how many are folded, works by keyboard, and keeps the focus. Unfolding lasts for the visit.
- [ ] The Release filters count and filter as the spec of [epic 43](../../43-release-filters-and-edition-names/spec.md) says, over the Releases shown.
- [ ] An Album with nothing in My formats says so and offers the same control, instead of looking empty.
- [ ] With all four Formats chosen the page is unchanged.
- [ ] The demo has an Album with folded Releases and a folded Edition, linked from `/demo`.
