# 42: Artist page — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The design round (01) can be held together with [41/01](../41-album-wishes-and-direct-wishlist/issues/01-choose-the-wish-popover-hints-and-confirmation.md) when both epics are open.
- 02 needs no design, so it can be built while 01 is open.

## Issue order

| Ticket                                                                                                                                        | Blocked by | Status          |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------- |
| [01: Choose the Artist page layout](./issues/01-choose-the-artist-page-layout.md)                                                             | None       | claimed         |
| [02: Store the Artist and discography](./issues/02-store-the-artist-and-discography.md)                                                       | None       | ready-for-agent |
| [03: Put the Artist and discography in cards](./issues/03-put-the-artist-and-discography-in-cards.md)                                         | 01, 02     | ready-for-agent |
| [04: Show an Artist description](./issues/04-show-an-artist-description.md)                                                                   | 01, 02, 03 | ready-for-agent |
| [05: Say something readable when the eligibility check times out](./issues/05-say-something-readable-when-the-eligibility-check-times-out.md) | None       | needs-triage    |
| [06: Read the Windows process list as UTF-8](./issues/06-read-the-windows-process-list-as-utf-8.md)                                           | None       | needs-triage    |
| [07: Stop a random folder name failing a worktree cleaning test](./issues/07-stop-a-random-folder-name-failing-a-worktree-cleaning-test.md)   | None       | needs-triage    |
