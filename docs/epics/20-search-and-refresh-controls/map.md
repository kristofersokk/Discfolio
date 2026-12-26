# 20: Search and refresh controls — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets touch separate pages and can run in any order.
- [02](./issues/02-move-artist-refresh-into-its-menu.md): The Artist menu holds Refresh discography; progress shows in the status line and the result in a toast, as on the Album page.
- [01](./issues/01-search-without-cache-controls.md): Search has no cache controls: submitting always fetches fresh results, and each section's count line shows the saved time, the refresh and its Retry.

## Issue order

| Ticket                                                                                                                            | Blocked by | Status       |
| --------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Search without cache controls](./issues/01-search-without-cache-controls.md)                                                 | None       | resolved     |
| [02: Move Artist refresh into its menu](./issues/02-move-artist-refresh-into-its-menu.md)                                         | None       | resolved     |
| [03: A failed discography still says it is loading](./issues/03-failed-discography-still-says-loading.md)                         | None       | claimed      |
| [04: Pressing Search hides saved results when MusicBrainz fails](./issues/04-enter-hides-saved-results-when-musicbrainz-fails.md) | None       | claimed      |
| [05: Retry on the Artist page loses the keyboard focus](./issues/05-discography-retry-loses-focus.md)                             | None       | needs-triage |
