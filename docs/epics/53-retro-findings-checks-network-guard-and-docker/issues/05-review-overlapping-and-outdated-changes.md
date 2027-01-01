# 05: Review overlapping and outdated changes

**Type:** implementation

**What to build:** Checks for data loss in the list of [Reviewer](../../../conventions/reviewer.md), for an epic that changes how something is loaded, stored or saved. Docs only. See the [spec](../spec.md).

What these reviews found when the prompt asked for it: an outdated page deleted Copies that its question did not name ([41/02](../../41-album-wishes-and-direct-wishlist/issues/02-confirm-in-discfolios-own-dialog.md)), two saves at once left a heart wrong ([41/04](../../41-album-wishes-and-direct-wishlist/issues/04-wish-for-editions-and-releases-from-their-hearts.md)), an older load replaced a newer one ([42/02](../../42-artist-page/issues/02-store-the-artist-and-discography.md)), and an unreadable answer was stored as "no image" ([42/06](../../42-artist-page/issues/06-remember-that-an-artist-has-no-image.md)).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The list asks the reviewer to try, not only to read: a second tab that changes the same Album before the first one saves, a second action while the answer to the first is held back, and an answer that ends out of order.
- [ ] It asks that a failed or unreadable answer is never stored as "there is none".
- [ ] It asks that stored entries keep their Copies, wishes and names when what they are matched by changes.
- [ ] The added text is at most 15 lines, and names no epic.
