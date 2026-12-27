# 22: Visual consistency pass

Status: resolved

## Problem Statement

The walkthrough found many small inconsistencies. Back links read "← Back" on the Album page and "Back to search" without an arrow on the Artist page. Filter fields differ: the Releases filter has a placeholder, Library, Wishlist and the Artist filter have none, and the Artist page's filter and sort labels sit on different lines. Artist names on cards are yellow underlined links when the Artist is known and plain text otherwise, which looks random. Library cards show only the Edition, Wishlist cards show Edition and Format, and only Library has an "Unknown" format chip. Card rows are ragged because titles have different lengths. On the Artist page, Album cards repeat the Artist's own name, "Discography complete." stays as a permanent line and the "..." menu floats far from the name. The Search form is narrower than its results. On phones, Release group panels run almost to the screen edge, group headers wrap inconsistently and the format tabs cut "Cassette" mid-word with "Unknown" hidden.

## Solution

One shared back link, one filter-field molecule, the same card details and chips on Library and Wishlist, even card rows, one look for Artist names, tidier Artist and Search pages and a fixed Album page phone layout. Each ticket moves the components it touches into the atomic folders.

## User Stories

1. As the user, I want one back link that returns to where I came from, so that going back works the same on every detail page.
2. As the user, I want every filter field to say what it searches, so that I know what to type.
3. As the user, I want filter and sort labels aligned, so that the filter row reads as one group.
4. As the user, I want Artist names to look the same whether or not they are links, so that cards do not look random.
5. As a keyboard or mouse user, I want linked Artist names to underline on hover or focus, so that I can still tell they open the Artist.
6. As the user, I want Library and Wishlist cards to show the Edition and Format, so that both pages tell me the same things.
7. As the user, I want the same format chips on Library and Wishlist, including Unknown, so that filtering works the same.
8. As the user, I want cards in a row to share one height, so that the grid looks tidy.
9. As the user, I want long titles clamped to two lines with the full title in a tooltip, so that cards stay even without losing the title.
10. As the user, I want Album cards on an Artist page to leave out that Artist's name, so that the page does not repeat it.
11. As the user, I want "Discography complete." to appear only while the discography is loading or partial, so that the page is not cluttered with a permanent status.
12. As the user, I want the Artist page's "..." menu to stay at the right of the name's line, where it is on other pages.
13. As the user, I want the Search form as wide as its results, so that the page lines up.
14. As a phone user, I want Release group panels inset like the rest of the page, so that the layout is even.
15. As a phone user, I want group headers to wrap the same way, so that the Edition groups look alike.
16. As a phone user, I want the format tabs to scroll with an edge fade, so that I can see there are more formats.
17. As a tablet user, I want the Library and Wishlist controls to fit at any width, so that I can search and sort with the sidebar open.

## Implementation Decisions

- One shared back link, "← Back", returns to the previous page in the app (Search, Library, Wishlist or an Artist) and falls back to Library when there is none.
- One filter-field molecule (label, input, placeholder saying what it searches) is used for the Library, Wishlist, Releases and Artist filters; labels share one baseline with the sort select.
- Artist names on cards use one text style; linked ones show an underline on hover and focus only.
- Library and Wishlist cards show "Edition · Format" and offer the same format chips, including Unknown when any Album has an unknown format.
- Cards in a row share one height; titles clamp to two lines with the full title as a tooltip.
- On phones, Release group panels use the page inset, group headers wrap the same way, and the format tabs scroll sideways with an edge fade.
- Components a ticket touches move into the atomic folders per the conventions' sharing rule.

The user chose these designs from sheets on 2026-12-27:

- 02: The label says what the field filters ("Filter Library", "Filter Wishlist", "Filter discography", "Filter Releases"); the sort label is "Sort by" on every page.
- 03: The Artist follows the title directly and the Edition line is pinned to the bottom of the card. A card of unknown format says "Unknown format". The Wishlist has no Unknown chip, because a wish has chosen formats or any format. Artist names on Search cards follow the same link style.
- 04: The "..." menu on the Artist page stays where it is. An Album by several Artists keeps its whole credit line there. The Search button sits beside the field where there is room.
- 05: The format tabs fade out with a chevron, and the Release count sits at the right of the Edition name's line.
- 06: Search and sort sit side by side under the format pills where there is room, and below each other on phones.

## Testing Decisions

- Browser tests find elements by role and accessible name: the back link returns to the previous page, filter fields have labels and placeholders, Artist names are links only where an Artist is known, cards show Edition and Format, Artist page cards leave out the Artist's name. Prior art: the existing Library, Wishlist, Artist and Album browser tests.
- Layout fixes (alignment, insets, wrapping, edge fade, equal heights) are checked with screenshots at 1280 and 390 wide attached to each ticket's Answer, plus a browser test of bounding boxes where a regression is likely, such as label baselines.

## Out of Scope

- Nested thin borders elsewhere (follow-up 12/05).
- The Release actions menu beside long titles on phones (follow-up 10/11).
- New features on any page.

## Further Notes

Decided in the grilling session on 2026-12-25 after a demo walkthrough of every view. Findings F5 to F11 and F14 to F19; decisions D18 to D21 and D23 to D26. Follow-ups 12/05 and 10/11 touch the same pages and can be picked up alongside if convenient. Ticket 06 was added on 2026-12-27 with the user and replaces follow-up 21/04.
