# 03: Build the Releases list grouped by Edition

**Type:** implementation

**What to build:** The album page's Releases list follows the chosen design: Releases are grouped under collapsible Edition headers showing the Edition name, track count and Formats, in the spec 11 Edition order. Each Release item is styled as chosen, with its contents unchanged. The format selector, search and sort work over the grouped list, an empty result says which filter hid everything, and the list works on a phone, with a keyboard and with a screen reader.

**Blocked by:** 02: Prototype Releases list variants for the user to choose from.

**Status:** resolved

- [x] Implement the variant recorded in ticket 02; delete all throwaway code.
- [x] Release item contents stay as built in epics 10 and 11; only the list and item styling change.
- [x] No thin-bordered item sits inside a thin-bordered container, in Edition groups or the list.
- [x] Edition groups are collapsible and keyboard-accessible.
- [x] Browser tests: Releases appear under their Edition headers; the format selector filters the grouped list and search and sort still work with it; the empty-filter message names the filter.
- [x] Demo-mode screenshots at desktop and mobile widths recorded in the Answer.

## Answer

- Built the design from [02's Answer](./02-prototype-releases-list-variants.md#answer).
  No prototype code was merged.
- `src/library/release-groups.ts` holds the list's rules, each unit tested in
  `tests/release-groups.test.ts`:
    - `releaseGroups` groups the shown Releases in Edition order, leaves out
      Editions with none shown, and puts Releases that are not in an Edition
      yet last. It takes the track count most of an Edition's Releases have,
      counting all of them, so filters don't change it.
    - `releaseDateLabels` gives the year, or the month and year where a year
      repeats in the group. A Release dated only by year keeps the year.
    - `releaseBadge` leaves out a disambiguation that equals the Edition name,
      ignoring case only.
- `ReleaseGroupSection` (`release-group.tsx`) is a labelled region per
  Edition.
    - Its `h3` holds a disclosure button (`aria-expanded`, `aria-controls`)
      that collapses and expands the group's list. Enter and Space work, and
      a collapsed list is `hidden`.
    - The track count, Format chips and Release count describe the button.
    - The header is sticky with an opaque background. It sits in the normal
      tab order, so it never traps focus. Release rows have a scroll margin so
      a focused row is not hidden under it.
    - Collapsed groups stay collapsed while filters change.
- Rows are plain grid items split by dividers:
    - Release titles are `h4`, under the Edition `h3`.
    - The date is a `<time datetime>` with the full date as its `title`.
    - The badge's first letter is capitalized with CSS.
    - The Edition chip is gone, and `ReleaseEditionChip` with it.
    - The phone layout uses a 6.25rem cover. The title, badge and metadata sit
      beside it, and the chips run full width below. The ⋯ glyph is centred on
      the title's first line.
    - There are no nested thin borders.
- A Release moved to another Edition is drawn again in its new group, and
  focus returns to its new ⋯ button.
- An empty result names the filter: "No CD Releases.", "No Releases match
  “live”.", "No CD Releases match “live”." or "No Releases with an unknown
  Format."
- `tests/releases-list-browser.test.ts` uses the demo data (No Jacket
  Required) and covers:
    - the headers, in order, with their details;
    - the dates (year, month and year, and a year-only date);
    - the hidden badge, and no Edition chip;
    - the sticky header;
    - collapsing with the keyboard and Tab order;
    - Format, search and sort on the grouped list;
    - the empty-filter messages.
- The existing browser tests now check the group a Release is in instead of
  its Edition chip.
- The "moved" marker is left to [06](./06-show-which-releases-the-collector-moved.md).
- Demo-mode review screenshots, with the list outlined: [desktop](../screenshots/12-03/12-03-final-desktop.png)
  and [mobile](../screenshots/12-03/12-03-final-mobile.png).
