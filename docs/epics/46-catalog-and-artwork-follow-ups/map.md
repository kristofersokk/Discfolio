# 46: Catalog and artwork follow-ups — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets do not depend on each other. 01 comes first because it is the only one about wrongly saved data.
- [02](./issues/02-keep-quiet-when-a-stored-cover-is-gone.md): A 404 for a cover is no failure of a refresh, also when a cover is stored, which stays.
- [04](./issues/04-show-and-finish-album-artwork-requests.md): Retry on an Album artwork shows the Skeleton, and an answer that is not used has its body cancelled.
- [03](./issues/03-take-cancelled-searches-out-of-the-queue.md): A cancelled search is not sent, or not tried again, once its turn comes; one that was already sent finishes and is saved.

## Issue order

| Ticket                                                                                                                | Blocked by | Status          |
| --------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Refuse a save when the saved selections changed](./issues/01-refuse-a-save-when-the-saved-selections-changed.md) | None       | ready-for-agent |
| [02: Keep quiet when a stored cover is gone](./issues/02-keep-quiet-when-a-stored-cover-is-gone.md)                   | None       | resolved        |
| [03: Take cancelled searches out of the queue](./issues/03-take-cancelled-searches-out-of-the-queue.md)               | None       | resolved        |
| [04: Show and finish Album artwork requests](./issues/04-show-and-finish-album-artwork-requests.md)                   | None       | resolved        |
