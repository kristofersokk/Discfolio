# 05: Keep shared components in design rounds

**Type:** implementation

**What to build:** Add to the conventions' design-round rule: prototypes reuse shared components (such as `FormatSelector`, `ReleaseArtwork` and the Release row pieces) in their existing look; changing a shared component's look is a design question shown to the user. The combined reviewer checks built CSS for overrides of shared components.

**Blocked by:** None

**Status:** resolved

- [x] The conventions have the rule and the review rule.

## Answer

The design-round rule in `docs/conventions.md` (User flows and visual clarity, step 1) now says prototypes reuse shared components in their existing look and that changing that look is a design question for the user. The once-per-epic review rule (Agent workflow and token use) now has the reviewer check built CSS for overrides of shared components.
