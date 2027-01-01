# 46: Catalog and artwork follow-ups — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets do not depend on each other. 01 comes first because it is the only one about wrongly saved data.
- [02](./issues/02-keep-quiet-when-a-stored-cover-is-gone.md): A 404 for a cover is no failure of a refresh, also when a cover is stored, which stays.
- [04](./issues/04-show-and-finish-album-artwork-requests.md): Retry on an Album artwork shows the Skeleton, and an answer that is not used has its body cancelled.
- [03](./issues/03-take-cancelled-searches-out-of-the-queue.md): A cancelled search is not sent, or not tried again, once its turn comes; one that was already sent finishes and is saved.
- [01](./issues/01-refuse-a-save-when-the-saved-selections-changed.md): A save from the Library dialog names the Editions, Copies and wishes its draft was made from, and every removal names the Copies that its question listed; the server refuses with 409 when they are not the saved ones
- [05](./issues/05-say-something-readable-when-a-request-fails.md): A failed request shows only messages written for the collector (`ReadableError`), and otherwise the sentence of the page for that failure
- [07](./issues/07-pick-every-changed-browser-test-on-linux.md): `test:linux -- --changed` picks every changed app test, by the same check as the app test guard
- [06](./issues/06-build-only-what-the-app-needs.md): The standalone output has only what the app and its start script need, and `test:standalone` starts a copy of it outside the repository
- Review of the epic: five minor findings were fixed, and the Answers of [01](./issues/01-refuse-a-save-when-the-saved-selections-changed.md), [05](./issues/05-say-something-readable-when-a-request-fails.md) and [06](./issues/06-build-only-what-the-app-needs.md) describe them. A Copy that is in another Album by now stops its removal; a save that names more than 500 Releases says so in readable words; and `test:standalone` checks the output itself for links that lead out of it, stops a killed server without waiting, and serves the static files. The review confirmed from the files that the Docker image before this epic could not start

## Issue order

| Ticket                                                                                                                | Blocked by | Status   |
| --------------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Refuse a save when the saved selections changed](./issues/01-refuse-a-save-when-the-saved-selections-changed.md) | None       | resolved |
| [02: Keep quiet when a stored cover is gone](./issues/02-keep-quiet-when-a-stored-cover-is-gone.md)                   | None       | resolved |
| [03: Take cancelled searches out of the queue](./issues/03-take-cancelled-searches-out-of-the-queue.md)               | None       | resolved |
| [04: Show and finish Album artwork requests](./issues/04-show-and-finish-album-artwork-requests.md)                   | None       | resolved |
| [05: Say something readable when a request fails](./issues/05-say-something-readable-when-a-request-fails.md)         | None       | resolved |
| [06: Build only what the app needs](./issues/06-build-only-what-the-app-needs.md)                                     | None       | resolved |
| [07: Pick every changed browser test on Linux](./issues/07-pick-every-changed-browser-test-on-linux.md)               | None       | resolved |
