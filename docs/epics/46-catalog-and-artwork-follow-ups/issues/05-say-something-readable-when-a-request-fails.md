# 05: Say something readable when a request fails

**Type:** bug

**What to build:** The fix for [42/07](../../42-artist-page/issues/07-say-something-readable-when-a-request-fails-on-the-other-pages.md). When a request of the Library, Wishlist, Search or Album page fails, the collector reads what failed and what to do, never the browser's own message ("Failed to fetch") or a raw list of validation errors. The Artist page already does this through `request` in `src/app/artists/[id]/discography.tsx` ([42/05](../../42-artist-page/issues/05-say-something-readable-when-the-eligibility-check-times-out.md)); make that one shared helper instead of a second one. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] When the app cannot be reached, loading and retrying on the Library, Wishlist, Search and Album pages each show a sentence that names what failed and says to try again.
- [ ] The same holds for each action that shows its error in a toast or a dialog: saving and removing Copies and wishes, refreshing, hiding Releases and correcting Editions.
- [ ] An answer in an unexpected form shows that sentence too, and no validation output.
- [ ] A reason that the server wrote for the collector, such as that the Editions have changed, still shows as it is.
- [ ] A request that the page cancelled itself shows no error.
- [ ] No component shows the message of a caught error without the shared helper having decided that it is readable.
