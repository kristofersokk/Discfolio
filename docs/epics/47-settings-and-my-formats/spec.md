# 47: Settings and My formats

Status: ready-for-agent

## Problem Statement

- Discfolio has no place for preferences.
- It treats vinyl, CD, digital and cassette alike. A collector who only cares about vinyl still chooses a Format for every wish, and scrolls past Releases they would never buy.

## Solution

A Settings page, whose first preference is My formats: the Formats the collector cares about, all four by default. The app then offers only those. With one Format, choices that no longer matter disappear. Nothing in the collection is ever hidden or changed.

## User Stories

1. As a collector, I want a Settings page in the navigation, so that I can find my preferences.
2. As a collector, I want to choose which Formats I care about, so that the app fits how I collect.
3. As a new collector, I want all Formats chosen at first, so that the app works before I set anything.
4. As a collector, I want at least one Format to stay chosen, so that I cannot put the app in a useless state.
5. As a collector, I want "any Format" on a wish to mean any of My formats, so that I need not repeat my choice on each wish.
6. As a collector, I want "any Format" to stay stored as such, so that my wishes still make sense when I choose more Formats later.
7. As a vinyl collector, I want a heart to add a wish at once, so that I am not asked a question with one answer.
8. As a vinyl collector, I want my Format preselected when I add to the Library, so that I save a press.
9. As a vinyl collector, I want Format filters to go when there is nothing to filter, so that the pages are calmer.
10. As a collector, I want Releases and Editions in other Formats folded away on Album pages, so that the list holds what I might want.
11. As a collector, I want to unfold them, so that I can still record something I own.
12. As a collector, I want Copies I own and wishes that name another Format always shown, so that a preference never seems to delete anything.
13. As a collector, I want to choose a Format again and have everything back as it was.
14. As a keyboard, screen reader or phone user, I want the same choices.

## Implementation Decisions

- The [glossary](../../glossary.md) defines My formats.
- **Storage:** preferences live in the database, each under its own name, with a schema and a default. A preference that was never set is absent and reads as its default, so "never set" can be told from "set to the default". A later onboarding needs that, see the [ideas](../../ideas.md). A stored value that no longer passes its schema reads as the default.
- The server reads the preferences for the first render, so no page changes its shape after it loads.
- **Settings page:** each change saves by itself, with a visible failure and a retry beside the field. The last chosen Format cannot be cleared, and the page says why.
- **Offered Formats:** the wish popover, the Library dialog and the Format filters offer My formats, plus any Format that the entry or list at hand already has.
- **One Format:** an Album or Edition heart adds a wish for any Format at once, and a second press removes it. A wish that names Formats still opens the popover, as does any heart when there are several Formats.
- **Filters:** a Format filter with fewer than two values is not shown.
- **Album pages:** Releases and Editions with none of My formats are folded behind "Show other formats", with their number. A Release of unknown Format is not folded, and neither is one that is owned or wished for, nor its Edition. Unfolding lasts for the visit and is not stored.
- Search and Artist pages are not filtered, because they do not know an Album's Formats.

## Testing Decisions

- Tests check what the collector sees or what is stored, not the components inside.
- No new seams. Reading and saving preferences is tested through exported functions with a test database. Hearts, filters, folding and the page are tested in browser tests that hold the app's API answers, as the Wishlist and Releases list tests do.

## Out of Scope

- Onboarding, which stays in the ideas.
- Preferences about buying, which [epic 50](../50-shipping-and-buying-preferences/spec.md) adds.
- Formats the app does not know yet, and sizes of vinyl.

## Further Notes

- Decided with the user in the grilling session of 2027-01-01.
- Waits for [41](../41-album-wishes-and-direct-wishlist/spec.md), [43](../43-release-filters-and-edition-names/spec.md) and [45](../45-split-the-largest-source-files/spec.md), which change the same hearts, Releases list and files.
