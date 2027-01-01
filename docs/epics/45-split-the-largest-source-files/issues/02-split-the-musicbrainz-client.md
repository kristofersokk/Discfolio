# 02: Split the MusicBrainz client

**Type:** implementation

**What to build:** Split `src/catalog/musicbrainz.ts` into modules with one purpose each. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Sending requests (queue, retries, validation), reading Releases and their media, Albums, and Artists with their discographies are in separate modules.
- [x] Every request still goes through the one queue, which only the request module can reach.
- [x] The existing tests pass with the same assertions.
- [x] The Answer lists the new files with the purpose and line count of each.

## Answer

`src/catalog/musicbrainz.ts` (1,337 lines) is gone. Its parts are in `src/catalog/`:

| File                         | Purpose                                                                                                               | Lines |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----- |
| `musicbrainz-request.ts`     | Sends requests: the queue, retries, time budget and validation, and what the requests share (page size, search terms) | 216   |
| `musicbrainz-releases.ts`    | Reads an Album's Releases with their media, tracklists and identification details                                     | 437   |
| `musicbrainz-albums.ts`      | Reads Albums: search, lookup, and whether an Album has a Release that is not a Pseudo-Release                         | 324   |
| `musicbrainz-artists.ts`     | Reads Artists: search, lookup and links                                                                               | 169   |
| `musicbrainz-discography.ts` | Reads an Artist's discography, with the cached evidence of eligible Albums                                            | 263   |
| `catalog-error.ts`           | `CatalogError`, which the client throws and the routes answer with                                                    | 11    |

- **Importers name the new modules.** There is no entry file: it would be one more file to read and would hide which part a caller uses. `code.md` has no rule on entry files, only that modules stay focused.
- **One queue:** it stays on `globalThis`, created only if it is missing, so a module that is loaded twice uses the same one. The request module exports `requestValidated`, not the queue, the unvalidated `request` or MusicBrainz's address. Because a global can be reached by name from anywhere, lint now refuses that name in the rest of `src/`. Tests may still use it.
- **Moved unchanged:** apart from imports, `export`, the second `declare global` and one new comment on `requestValidated`, the lines of the new files are those of the old one.
- **Documents:** the comments in `openapi/musicbrainz/overlay.yml` and `tests/support/no-request-spacing.ts` name the new files, and `code.md` says how to send a request. Tickets of resolved epics keep the old name, as a record of their time.
- **Tests:** only imports and that comment changed in the existing ones; no assertion was removed or weakened. The new `tests/musicbrainz-queue.test.ts` was seen failing both ways: without the lint rules the queue's use in `musicbrainz-albums.ts` passed lint, and with a queue per copy of the module two requests went 22 ms apart instead of a second.
