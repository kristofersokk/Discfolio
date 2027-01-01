# 06: Name countries in the Release metadata

**Type:** follow-up

Found while building [03](./03-drop-the-disc-count-of-digital-releases.md). Release rows now say "United Kingdom", but the "View metadata" dialog of the same Release still lists its country and release events by code, such as "GB, 2016-04-15", apart from Europe and Worldwide (`formatReleaseEvent` in `catalog-source-menu.tsx`). `countryName` has the names.

**Blocked by:** None

**Status:** needs-triage

- [ ] The metadata dialog names the countries of a Release as its row does, and keeps an unknown code.
