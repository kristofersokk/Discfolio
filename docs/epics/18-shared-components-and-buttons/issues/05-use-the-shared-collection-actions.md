# 05: Use the shared collection actions

**Type:** implementation

**What to build:** One Library and Wishlist actions molecule with the chosen states replaces the icon buttons, text pills and green icon on the Album hero, Edition cards, Release rows and the collection dialog.

**Blocked by:** 03

**Status:** resolved

- [ ] Every place shows the chosen states with one owned colour. Not fully met (epic review): an owned Library action that goes pending shows yellow on green, not the tertiary outline (H1), and the collection dialog's owned-format checkboxes and Release picks are tertiary, not the owned colour (L6). Both are in the review's design round.
- [x] Browser tests find the actions by role and name.
- [x] Screenshots at 1280 and 390 wide match the design round.

## Answer

Built the `CollectionAction` molecule (`src/components/molecules/collection-action.tsx`, tested in `tests/collection-action.test.ts` and in the gallery) and used it in all four places. It follows the 02 design: not owned is an outline button with the outlined icon; owned Library is solid `secondary` with the filled icon and "In Library"; wished is a gold outline with a filled heart and "On Wishlist"; pending is a Spinner in a tertiary outline; disabled is the Button's 40% faded style.

- **Album hero:** labelled, md; the old hover tooltip and `.collection-icon-button` styles are gone.
- **Edition cards:** icon-only sm (32 px squares); the name and Formats line now start at the first button's edge.
- **Release rows:** labelled sm on desktop; on phones icon-only 32 px buttons (via `usePhoneLayout`) replace the small green marks, which were removed with their CSS. The Release menu items stay.
- **Collection dialog:** Edition switches on are solid `secondary` with the dark knob; Save selections is a primary `Button` and Close an outline `Button`.
- The icons moved to `src/components/atoms/collection-icons.tsx`. Release row on-state names for the Wishlist are now "On Wishlist: edit collection…".
- Browser tests find the actions by role and name; the phone test now checks the icon-only 32 px buttons instead of marks.

Screenshots (changes outlined, compared with `screenshots/18-02/`; no deviation seen):
[hero 1280](../screenshots/18-05/18-05-album-hero-1280.png), [hero 390](../screenshots/18-05/18-05-album-hero-390.png),
[Edition cards 1280](../screenshots/18-05/18-05-edition-cards-1280.png), [390](../screenshots/18-05/18-05-edition-cards-390.png),
[Release rows 1280](../screenshots/18-05/18-05-release-rows-1280.png), [390](../screenshots/18-05/18-05-release-rows-390.png),
[dialog 1280](../screenshots/18-05/18-05-collection-dialog-1280.png), [390](../screenshots/18-05/18-05-collection-dialog-390.png),
full pages [1280](../screenshots/18-05/18-05-full-1280.png) and [390](../screenshots/18-05/18-05-full-390.png).

![Desktop](../screenshots/18-05/18-05-full-1280.png)

![Phone](../screenshots/18-05/18-05-full-390.png)

Follow-up: [11](./11-match-collection-action-names-to-their-labels.md).
