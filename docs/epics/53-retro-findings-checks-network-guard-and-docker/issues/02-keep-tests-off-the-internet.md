# 02: Keep tests off the internet

**Type:** implementation

**What to build:** A test that would ask an outside service fails at once, with a message that names the address and the variable to set. See the [spec](../spec.md).

`tests/setup/isolate-local-state.mjs` is loaded in every test process. `scripts/browser-test-server.mjs` already points the Wikimedia services at a closed local port and refuses to start without the other two addresses.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] In a test process, each outside service of the app (`DISCFOLIO_MUSICBRAINZ_URL`, `DISCFOLIO_ARTWORK_URL`, `DISCFOLIO_WIKIDATA_URL`, `DISCFOLIO_COMMONS_URL`, `DISCFOLIO_WIKIPEDIA_URL`) has a closed local address unless the test sets one.
- [ ] `fetch` to an address that is not on this computer is refused in test processes, also when the app would catch the error: the test then still fails.
- [ ] Tests that mock `fetch`, or that check real addresses without a request, still pass.
- [ ] Tests that turn out to have used the internet get a local stand-in and keep their assertions. The Answer names them, with their time before and after.
- [ ] A test covers the guard, and [Testing](../../../conventions/code.md#testing) mentions it.
