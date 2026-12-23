# 02: Prototype Releases list variants for the user to choose from

**Type:** prototype

**What to build:** Two or three throwaway Releases-list variants, grouped by derived Edition, running in demo mode with real-looking data, with Playwright screenshots of each at desktop and mobile widths. The user chooses and gives feedback over as many rounds as needed, per the visual design rule in the conventions, until they like the design and have no further suggestions; the final choice and screenshots are recorded in this epic.

**Blocked by:** 01: Share the format selector with the Library and Wishlist, and require UI review.

**Status:** resolved

- [x] Build two or three distinct variants as throwaway prototypes, per the visual design rule in the conventions. They differ meaningfully in the styling of the list and of each Release item (cards versus rows, surface and border weight, spacing and density, artwork size, states, phone layout) and in how Edition groups frame their items. Item contents stay as they are: badge, detail chips with the Edition chip, metadata lines and the Release menu. No variant puts a thin-bordered item inside a thin-bordered container (see the spec).
- [x] Capture desktop and mobile screenshots of each in demo mode, cropped to the list and outlined where it changed, and save them in the epic directory.
- [x] Present the screenshots to the user for their choice and feedback, revise or produce new candidates, and repeat until the user has no further suggestions.
- [x] Record the final design, the feedback from each round and the final screenshots in the Answer and in the map's Decisions-so-far.
- [x] Prototype code is not merged to the integration branch; only the screenshots and the decision are.

## Answer

Six design rounds in demo mode on No Jacket Required, each shown as cropped,
outlined Playwright screenshots at 1280 and 390 px wide. All screenshots are in
[screenshots/12-02](../screenshots/12-02/). The throwaway prototype code was never
merged; its branch, `ticket/12-02`, is deleted once 03 is built.

### Rounds

1. **A** (one outlined list per Edition with divided rows), **B** (outlined
   cards in two columns under tinted header bands) and **C** (one borderless
   tinted panel per Edition, compact plain rows), against the old list
   (`12-02-r1-before-*`). The user chose C and asked for bigger covers and
   more visual separation between Releases.
2. Three C variants with bigger covers: **C1** (darker tiles per Release),
   **C2** (roomy rows with full-width hairline dividers, 5rem covers) and
   **C3** (alternating tints with a brand accent bar). The user chose C2.
3. Three C2 refinements: **C2a** (inset dividers, a stronger line under the
   header, focus ring), **C2b** (6.5rem covers with a soft shadow, a bigger
   bold Edition name, Formats as small chips in the header, stronger
   dividers) and **C2c** (bolder titles, a muted metadata line, more spacing;
   on phones only the title beside the cover). The user chose C2b for desktop
   and C2c for mobile, with an even bigger phone cover, the metadata line beside
   the cover, and shorter dates (see below).
4. The combined design (`12-02-r4-*`). The user asked for the phone ⋯ menu to
   line up with the title and for the badge to start with a capital letter.
5. Those two fixes (`12-02-r5-*`). The user asked whether the Edition chip and
   a badge repeating the Edition name were needed, since the group header
   already names the Edition. They agreed to remove both, with the badge
   compared ignoring case.
6. Edition chip removed, matching badges hidden, sticky group headers
   (`12-02-r6-*`, `12-02-r6-sticky-mobile.png`). The user approved this
   round as final.

### Final design

**List and groups**

- Releases are grouped by derived Edition in the Edition order of spec 11.
- Only Editions with visible Releases are shown.
- Each group is a borderless panel on `--color-surface`, rounded 0.85rem, with
  1rem between panels. There is no outer box, and no thin border at any level.
- **Group header**, a collapsible disclosure with a chevron:
    - the Edition name, 1.3rem bold (1.15rem on phones);
    - the track count, muted, such as "10 tracks";
    - the Edition's Formats, as small borderless tinted pill chips;
    - the Release count, such as "4 Releases", muted, at the right on desktop
      and wrapped under the name on phones.
- The header sticks to the top of the viewport while its group scrolls past.
  Its background is opaque (the panel colour). The app has no fixed top bar,
  so it sticks at `top: 0`.

**Rows**

- Rows are plain, separated by a full-width hairline divider (foreground at
  18%). There are no tiles or zebra tints.
- Rows have a light tint on hover and a visible focus ring.

**Desktop (C2b)**

- The row is a grid with the cover column at 6.5rem and a 1.25rem gap.
- The cover is rounded 0.5rem with a soft shadow.
- Beside the cover: the title with the ⋯ menu at the right, then the badge,
  the metadata line and the detail chips.

**Mobile (from C2c)**

- The cover is about 6.25rem, top-aligned.
- To its right: the title with the ⋯ menu, the badge, and the metadata line
  ("Official · Europe · 2020").
- The detail chips, MusicBrainz format lines and notes run full width below the
  cover.
- The ⋯ glyph is centred on the title's first line; the 2.75rem touch target
  stays.

**Content changes (user decisions)**

- **Dates.** The metadata line shows only the year. Within one Edition group,
  when two or more of the shown Releases share a year, each of those whose date
  has a month shows month and year, such as "Apr 2016". A Release whose date is
  only a year shows the year even when others share it. Other Releases in the
  group show the year. The full date is kept in `<time datetime>` and its
  `title`. Sort and filter still use full dates.
- **Badge capital.** The disambiguation badge shows its first letter
  capitalized ("Limited edition, reissue, remastered, 180g"). The stored text
  is unchanged, and the rest is never uppercased.
- **No Edition chip.** Grouped rows no longer show the Edition chip, because
  the group header names the Edition. The other detail chips stay, and moving
  a Release stays in the ⋯ menu. The chip's "· moved" marker for Releases the
  collector moved went with it; showing that again is
  [06](./06-show-which-releases-the-collector-moved.md).
- **Badge equal to the Edition name.** The badge is hidden when its text equals
  the row's Edition display name, ignoring case only: no trimming and no fuzzy
  match. For example, "deluxe edition" is hidden in the "Deluxe edition" group.
