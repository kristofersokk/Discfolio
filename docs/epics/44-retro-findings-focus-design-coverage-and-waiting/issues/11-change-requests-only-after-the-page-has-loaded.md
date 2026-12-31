# 11: Change requests only after the page has loaded

**Type:** implementation

**What to build:** `npm run shot` can hold, fail or answer a request only once the page has loaded. Found while building [06](./06-reach-more-states-with-npm-run-shot.md).

`--hold`, `--fail` and `--answer` work from the first request on. A design round for the Artist page needed a loaded discography whose refresh is still running, and the refresh asks for the same URL as the first load, so no pattern can tell the two apart. One state of the 16 in that round's own script needed this.

**Blocked by:** None

**Status:** needs-triage

- [ ] An option or a step makes the changes start after the page has loaded, or after a given click.
