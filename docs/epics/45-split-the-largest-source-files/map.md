# 45: Split the largest source files — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets do not depend on each other.
- [01](./issues/01-split-the-edition-selections-component.md): The Edition selections are split into hooks for the state and components for the view, and the state stays above the dialog
- [02](./issues/02-split-the-musicbrainz-client.md): The MusicBrainz client is split into requests, Releases, Albums, Artists and discographies; importers name these modules, and lint refuses the request queue outside the request module
- Review of the epic: no change in behavior was found, also when old and new code were run side by side. One unused type was deleted. Left as it is: three props of `EditionCard` carry the card's own messages to its parent and back.

## Issue order

| Ticket                                                                                              | Blocked by | Status   |
| --------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Split the Edition selections component](./issues/01-split-the-edition-selections-component.md) | None       | resolved |
| [02: Split the MusicBrainz client](./issues/02-split-the-musicbrainz-client.md)                     | None       | resolved |
