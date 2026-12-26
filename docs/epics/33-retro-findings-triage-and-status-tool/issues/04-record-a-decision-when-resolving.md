# 04: Record a decision when resolving a ticket

**Type:** implementation

**What to build:** `npm run status -- NN/MM resolved --note "<text>"` also adds the ticket's line to Decisions-so-far in the epic's map, as `- [MM](./issues/<file>): <text>`. The issue tracker workflow asks for that line on every resolved ticket, and in epic 28 each one was written by a one-off script. See the [spec](../spec.md).

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] The line is added at the end of Decisions-so-far, linking the ticket's file, and the map stays Oxfmt-formatted.
- [ ] Refused: `--note` with an epic number or with a status other than `resolved`, an empty note, and a map without a Decisions-so-far section; nothing is written then.
- [ ] Resolving without `--note` works as before.
- [ ] Tested through the status module's exported functions with fixture epic folders.
- [ ] The issue tracker's resolving step names the option.
