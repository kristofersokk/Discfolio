# 04: Use one missing-image placeholder

**Type:** implementation

**What to build:** One shared placeholder atom replaces "No artwork", "No exact cover" and "No verified artist image available", scaled to its size, with screen reader text naming the missing image.

**Blocked by:** 02, 03

**Status:** ready-for-agent

- [ ] Album, Release and Artist images show the same placeholder look at every size.
- [ ] Browser tests find it by role and name.
- [ ] Screenshots at 1280 and 390 wide are attached to the Answer.

## Comments

- 2026-12-26, design round: the user chose **A** from [the 1280 comparison](../screenshots/19-04/19-04-design-compare-1280.png) ([390](../screenshots/19-04/19-04-design-compare-390.png)). A quiet stroke glyph by kind (a disc for Album and Release covers, a person for Artist portraits) in `muted-foreground` on the `surface` fill, about 34% of the box (16–72px), with no visible text. Screen-reader name "Cover image missing" / "Artist image missing", naming the kind more exactly where it is known (Album cover, Release cover). Contrast is 7.73:1. Build it with these and confirm with Before | Built crops.
