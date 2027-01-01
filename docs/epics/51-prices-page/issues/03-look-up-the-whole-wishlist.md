# 03: Look up the whole Wishlist

**Type:** implementation

**What to build:** Opening the Prices page looks up the wishes whose prices are old, shows answers as they arrive, and can be stopped and continued. See the [spec](../spec.md).

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Several wishes of one Album cause one lookup of its text at each Store. Wishes that are not searched cause none.
- [ ] Rows do not jump while the collector reads or uses them when answers arrive.
- [ ] Progress says how many wishes are done. Stop ends the run after the requests that were sent.
- [ ] Opening the page again, or restarting the app, goes on with what is missing.
- [ ] An Album page opened during a run gets its prices first.
- [ ] A broken or refusing Store ends its part of the run, and the page says so once and not for each wish.
- [ ] Two tabs cause one run.
- [ ] Progress is announced to a screen reader now and then, not for every wish.
