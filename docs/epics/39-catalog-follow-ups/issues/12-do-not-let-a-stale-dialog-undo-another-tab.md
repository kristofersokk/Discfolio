# 12: Do not let a stale dialog undo what another tab changed

**Type:** follow-up

Found in the review of the epic, and older than it. In the Library dialog, a Release that is both owned and wished for offers "Remove <title> from Wishlist". If its Copy is deleted meanwhile, for example in another tab, saving that tick creates a Copy again. Confirmed in a browser.

- The dialog (`src/app/albums/[id]/edition-selections.tsx`, `save`) sends every `removeWishReleaseIds` entry as a `releaseIds` entry too, and `src/library/selections.ts` adds a Copy for such a Release when there is none.
- The 409 check from [02](./02-refuse-a-save-from-an-outdated-edition-dialog.md) does not catch it, because it compares the Editions, and those did not change.

In the same way, a stale dialog can add back or remove a whole-Edition Copy or wish that another tab changed, since a save sends the whole draft and not what the user changed in it.

**Blocked by:** None

**Status:** needs-triage

- [ ] Removing an exact wish in the Library dialog never creates a Copy.
- [ ] A save from a dialog whose saved selections changed meanwhile does not undo that change unnoticed.
