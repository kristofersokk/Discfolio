# 06: Tell a broken Store from a refusing one

**Type:** implementation

**What to build:** Each Store has a state: working, broken or refusing, with the time it was last seen working. A command checks one Store or all. See the [spec](../spec.md).

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] A lookup that finds nothing, or misses needed values, looks up the Store's known product, at most once a day. Only if that cannot be read is the Store broken.
- [ ] 403, 429 and a page with a challenge mean refusing. Requests to that Store stop for the time in `Retry-After`, or for an hour, and its waiting lookups end as failed.
- [ ] A Store that cannot be reached is neither broken nor refusing.
- [ ] A broken or refusing Store keeps its Offers and does not hold up the others. The state clears by itself after a lookup that works.
- [ ] The check command reads the known product, compares the Store's `robots.txt` with the paths the definition uses, and says in plain words what failed and which value was missing.
- [ ] A definition without a known product is refused, unless it is link-only.
