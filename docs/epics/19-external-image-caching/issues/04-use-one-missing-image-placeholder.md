# 04: Use one missing-image placeholder

**Type:** implementation

**What to build:** One shared placeholder atom replaces "No artwork", "No exact cover" and "No verified artist image available", scaled to its size, with screen reader text naming the missing image.

**Blocked by:** 02, 03

**Status:** resolved

- [ ] Album, Release and Artist images show the same placeholder look at every size.
- [ ] Browser tests find it by role and name.
- [ ] Screenshots at 1280 and 390 wide are attached to the Answer.

## Comments

- 2026-12-26, design round: the user chose **A** from [the 1280 comparison](../screenshots/19-04/19-04-design-compare-1280.png) ([390](../screenshots/19-04/19-04-design-compare-390.png)). A quiet stroke glyph by kind (a disc for Album and Release covers, a person for Artist portraits) in `muted-foreground` on the `surface` fill, about 34% of the box (16–72px), with no visible text. Screen-reader name "Cover image missing" / "Artist image missing", naming the kind more exactly where it is known (Album cover, Release cover). Contrast is 7.73:1. Build it with these and confirm with Before | Built crops.

## Answer

`MissingImage` (`src/components/atoms/missing-image.tsx`) replaces "No artwork", "No exact cover" and "No verified artist image available". It is design A: a stroke glyph (disc for covers, person for Artist portraits) in `muted-foreground` on the `surface` fill, sized by container query to 34% of its box (16–72px), with no visible text. It is a `role='img'` named "Album cover missing", "Release cover missing" or "Artist image missing" ("Cover image missing" when the kind is unknown). It fills its parent, so the Album frame, Release cover and Artist portrait boxes decide the size. Browser tests now find it by role and name; the component gallery (`/gallery`) lists every kind at four sizes and its browser test checks the names.

Design | Built at [1280](../screenshots/19-04/19-04-built-1280.png) and [390](../screenshots/19-04/19-04-built-390.png) (rows: Album hero, Edition card, Release row, Artist portrait, small). Release row placeholders now use the `surface` fill like the others (they were on `background`).

Not covered by screenshots: the Album frame keeps its 1px border, so its placeholder sits inside it; the design sheet drew an extra inner frame there that is not built.
