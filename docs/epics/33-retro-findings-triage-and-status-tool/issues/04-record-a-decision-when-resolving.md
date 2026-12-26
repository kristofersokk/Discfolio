# 04: Record a decision when resolving a ticket

**Type:** implementation

**What to build:** `npm run status -- NN/MM resolved --note "<text>"` also adds the ticket's line to Decisions-so-far in the epic's map, as `- [MM](./issues/<file>): <text>`. The issue tracker workflow asks for that line on every resolved ticket, and in epic 28 each one was written by a one-off script. See the [spec](../spec.md).

**Blocked by:** 03

**Status:** resolved

- [x] The line is added at the end of Decisions-so-far, linking the ticket's file, and the map stays Oxfmt-formatted.
- [x] Refused: `--note` with an epic number or with a status other than `resolved`, an empty note, and a map without a Decisions-so-far section; nothing is written then.
- [x] Resolving without `--note` works as before.
- [x] Tested through the status module's exported functions with fixture epic folders.
- [x] The issue tracker's resolving step names the option.

## Answer

`npm run status -- NN/MM resolved --note "<text>"` goes through the new
`setStatusWithNote` in `scripts/epic-status.mjs`. It checks everything first,
then adds the line at the end of Decisions-so-far, formats the epic's map and
resolves the ticket as before. Line breaks in the note become spaces. It also
refuses a map that does not exist or has conflict markers. The issue tracker's
Wayfinding section and step 7 of
[Building a ticket](../../../conventions/implementer.md#building-a-ticket) name
the option. This ticket's own line in the map was written with it.

[05](./05-keep-the-epic-map-formatted-when-a-follow-up-is-removed.md) records an
older layout defect found here: removing a follow-up row can leave the main
epic map unformatted.

Tests in `tests/epic-status.test.ts`, seen failing first:

- "resolving with a note adds it at the end of the decisions, in a formatted
  map": `TypeError: setStatusWithNote is not a function`.
- "a note is refused, and nothing is written, for each wrong input": the
  message was `No ticket 01` instead of the one asking for a ticket.
- "the command records the note of a resolved ticket":
  `Unknown option '--note'`.

"the first decision goes into an empty section, or below its text" passed on its
first run, because the first implementation already covered it. The existing
tests of `setStatus` cover resolving without a note.
