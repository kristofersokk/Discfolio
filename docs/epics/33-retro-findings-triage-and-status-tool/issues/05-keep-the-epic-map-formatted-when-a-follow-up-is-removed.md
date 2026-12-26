# 05: Keep the epic map formatted when a follow-up is removed

**Type:** implementation

**What to build:** Resolving a ticket leaves the epic map as Oxfmt formats it, also when the removed row was the widest of the Open follow-ups table.

**Blocked by:** None

**Status:** needs-triage

Found while building [04](./04-record-a-decision-when-resolving.md). `setStatus` in `scripts/epic-status.mjs` removes the follow-up row but keeps the column widths. On a copy of the maps of 2026-12-26, `npm run status -- 34/09 resolved` left `docs/epics/map.md` failing `oxfmt --check`, so the pre-commit hook would refuse the commit until `npm run format` or `npm run status -- --sync` runs. This was so before epic 33.
