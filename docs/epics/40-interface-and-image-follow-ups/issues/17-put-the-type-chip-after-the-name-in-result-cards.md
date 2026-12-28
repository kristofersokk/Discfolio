# 17: Put the type chip after the name in result cards

**Type:** implementation

**What to build:** In the result cards of the Search page and of the Artist page's discography, the chip that says "Album" or another type stands after the name instead of before it. The Artist chip on the Search page moves too, so that all result cards read alike. The user asked for this on 2026-12-28. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The type chip follows the name in Album and Artist cards on the Search page and in the discography, at every width and text size.
- [ ] With a long name the chip follows the last word. It may wrap to a line of its own, but never breaks inside.
- [ ] A card link's accessible name has the name first, with a space before the type, such as "Full Circle Album".
- [ ] The Skeletons of the cards have the chip after the name too.
- [ ] Browser tests cover the order, the wrapping and the accessible name.
