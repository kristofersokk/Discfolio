# 08: Remove old demo temp folders

**Type:** implementation

**What to build:** `npm run demo` removes `discfolio-demo-*` temp folders older than a day when it starts, skipping the folder of a running recorded demo.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Old folders are removed and a running demo's folder is kept; tested against a temp fixture.
