# 03: Wish for an Album

**Type:** implementation

**What to build:** Pressing an Album's heart opens the Format popover and saves an Album wish, which the Wishlist page shows as "Any edition". Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01, 02

**Status:** resolved

- [x] An Album wish is stored without an Edition, with its Formats and date. The database refuses a second one for the Album, and a wish that names a Release but no Edition.
- [x] An Album can be wished for before any of its Editions or Releases is known, and that creates no Edition.
- [x] Deriving Editions again, a catalog refresh and removing other entries leave the Album wish as it is.
- [x] The Album's heart is on only for the Album wish. Pressing it again changes the Formats, keeping the date, or removes that wish only.
- [x] The Album shows the chosen hint while its Editions or Releases are wished for.
- [x] The Wishlist page lists the wish as "Any edition" beside the Album's other wishes, and the Format filter, sorting and counts include it.
- [x] Search results and the Artist page show the Album as on the Wishlist.
- [x] The popover works by keyboard and screen reader and at 390 wide, and gives the focus back to the heart.
- [x] The demo has an Album with an Album wish and one with wishes at every level, both linked from `/demo`. The user guide describes Album wishes.

## Answer

A wish without an Edition is the Album wish. The baseline migration makes
`wishlist_selections.edition_id` nullable, with a partial unique index for one
Album wish per Album and a check that a wish with a Release has an Edition.
Derivation loads only wishes with an Edition. `PUT` and `DELETE` on
`/api/albums/[id]/wish` save and remove the wish that `target` names; only
`{ type: 'album' }` so far.

The heart is `WishHeart` (`src/app/albums/[id]/wish-heart.tsx`), with the
popover, count, tooltip and sentence, and `src/library/wishes.ts` counts the
wishes below it. Both take an Edition too, for
[04](./04-wish-for-editions-and-releases-from-their-hearts.md): `iconOnly`,
another `target` text and `wishesBelow({ releases })`. The Album's heart no
longer asks before it removes. The Edition hearts and the Wishlist dialog are
unchanged, and the dialog leaves the Album wish alone.

- Adding: [1280 wide](../screenshots/41-03/popover-add-1280.png), [390 wide](../screenshots/41-03/popover-add-390.png)
- An existing wish: [1280 wide](../screenshots/41-03/popover-exists-1280.png), [390 wide, opening upwards](../screenshots/41-03/popover-exists-390.png)
- A failed save: [1280 wide](../screenshots/41-03/popover-failed-1280.png), [390 wide](../screenshots/41-03/popover-failed-390.png)
- The count: [1280 wide](../screenshots/41-03/count-1280.png), [390 wide](../screenshots/41-03/count-390.png)
- The tooltip: [1280 wide](../screenshots/41-03/tooltip-1280.png), [390 wide](../screenshots/41-03/tooltip-390.png)
- Wishlist cards: [1280 wide](../screenshots/41-03/wishlist-cards-1280.png), [390 wide](../screenshots/41-03/wishlist-cards-390.png)

### Met later

Search results had never shown "On Wishlist" or "In Library", so that half of
the criterion rested on a wrong assumption, and nobody had chosen a design for
it. [06](./06-show-in-search-what-is-saved.md) chose and built the badges there.
The Artist page showed the Album as on the Wishlist with this ticket.

### Settled here

What the design left open follows the closest existing pattern:

- **Pending:** the pressed button shows the Spinner, the chips and the other
  button are disabled, and the popover does not close until the answer.
- **Errors:** the popover stays with its choices and shows the error, and a
  toast tells of it too. The focus stays on the pressed button.
- **Closing** with Escape or a press outside drops the choices without a
  question. The focus goes back to the heart.
- **The sentence** names only what there is: "2 Editions on your Wishlist". It
  is also the heart's description for screen readers.
- **Names of the heart:** "Add Album to Wishlist" and "On Wishlist: change or
  remove Album wish".
- **Toasts:** "Any edition of Ten saved on Wishlist." and "… removed from
  Wishlist."
- **A low window**, as at 200% zoom: the popover scrolls, above the phone's
  navigation bar.
- **The Wishlist's filter field** also finds "any edition", and the Album wish
  stands first on its card.
- **The Standard edition's name** on the cards stays "Standard", as on every
  card today. The approved picture has "Standard edition".

### Tests

Seen failing, each with the behaviour taken out:

- `album-wish`: a plain index and no check ("the database refuses a second Album
  wish…": no exception); removal of all wishes ("removing the Album wish keeps
  the other wishes…"); removal of other entries, and the dialog, that include
  the Album wish ("changing and removing the other entries…"); always creating
  ("wishing for an Album again…": 500); derivation that includes it ("deriving
  the Editions again…"); no `anyEdition` ("the Wishlist lists the Album wish…").
- `collection-browsing`, "an Album wish is listed first and apart…": without its
  own key, its place or its text in the filter.
- `wishes`, both tests: other counts, no "also", and always a plural.
- `demo-mode-seed`: Occupied City with an Edition wish.
- `album-wish-browser`: the focus lost after a failure; a popover that closes
  while it saves; no error in it; a popover behind the phone's navigation bar;
  4 px between the wishes of a card.

Not seen failing: "an Album is wished for before any Edition or Release is
known" and "invalid wish requests are refused", which the missing route would
fail, and that a popover opened again while it closes starts from the saved wish.

Changed. The second no longer counts the entries, only the Albums:

- `demo-derived-editions` and `demo-page-browser` expect the new demo wish and
  links, and `releases-loading-browser` the heart's new name.
- `seed-with-demo-data` and `demo-mode-startup` compare the Wishlist's distinct
  Albums, because Ten now has several entries.
- `collection-model` expects the new check to refuse a wish with a Release and no
  Edition, where `edition_id` was not nullable before.
- `migration-format-constraints` loosens `formats` too, because a nullable
  `edition_id` no longer makes the generated migration rebuild the wishes. It
  also expects the new check in the rebuilt table.
