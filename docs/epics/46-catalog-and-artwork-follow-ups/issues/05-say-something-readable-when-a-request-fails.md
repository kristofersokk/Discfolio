# 05: Say something readable when a request fails

**Type:** bug

**What to build:** The fix for [42/07](../../42-artist-page/issues/07-say-something-readable-when-a-request-fails-on-the-other-pages.md). When a request of the Library, Wishlist, Search or Album page fails, the collector reads what failed and what to do, never the browser's own message ("Failed to fetch") or a raw list of validation errors. The Artist page already does this through `request` in `src/app/request.ts` ([42/05](../../42-artist-page/issues/05-say-something-readable-when-the-eligibility-check-times-out.md)); make that one shared helper instead of a second one. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] When the app cannot be reached, loading and retrying on the Library, Wishlist, Search and Album pages each show a sentence that names what failed and says to try again.
- [x] The same holds for each action that shows its error in a toast or a dialog: saving and removing Copies and wishes, refreshing, hiding Releases and correcting Editions.
- [x] An answer in an unexpected form shows that sentence too, and no validation output.
- [x] A reason that the server wrote for the collector, such as that the Editions have changed, still shows as it is.
- [x] A request that the page cancelled itself shows no error.
- [x] No component shows the message of a caught error without the shared helper having decided that it is readable.

## Answer

`src/app/readable-error.ts` replaces `src/app/request.ts` as the one shared helper. What is written for the collector, by the server or by the pages, is thrown as a `ReadableError`; `readableMessage(caught, failure)` shows only such a message, and otherwise the sentence of the page for that failure. The Artist page and the saved badges use it too, with the same sentences as before. Most sentences existed already, as the text of the toast.

- **New words:** "Please retry." was added where it was missing: "Library could not be loaded.", "Catalog releases could not be loaded.", "The Release could not be moved." and "The Edition could not be renamed.". In the toast of fulfilled wishes, "Removal from Wishlist failed. Please retry." replaces "Nothing was removed. Please retry.", because the wishes may be removed although the answer was lost.
- **A refresh that stopped halfway** says "Catalog refresh is incomplete. Progress was saved; please retry.", followed by the server's reason if there is one.
- **An answer in an unexpected form** keeps the sentence that the page had for it, such as "Library returned invalid entries. Please retry.". Where the page had none, it shows the same sentence as without a connection.
- **Hiding Releases:** the app has no such action, so there was nothing to change.

At 1280 and 390 wide, with the app unreachable:

- the Library: [1280 wide](../screenshots/46-05/library-unreachable-1280.png), [390 wide](../screenshots/46-05/library-unreachable-390.png)
- saving an Edition's wish: [1280 wide](../screenshots/46-05/wish-unreachable-1280.png), [390 wide](../screenshots/46-05/wish-unreachable-390.png)

**Tests seen failing first**, in the new `tests/failed-request-browser.app.test.ts`: 18 of its 20 cases. They showed "Failed to fetch" or, for an unexpected form, the raw list of validation errors. "the Library, in an unexpected form" and "a load that the page cancelled" passed from the start, and guard what was right already. No test was removed or weakened.

### Review of the epic

A save that names more than 500 Releases showed "Too big: expected array to have <=500
items", in the dialog and from the PUT. The three lists of Release IDs share one schema
now, with "Choose at most 500 Releases at a time.". Seen failing first in
`outdated-selections`, once for each list, with the old message.
