# 17: Demo cover art and demo page — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- The tickets touch separate parts of the demo and can run in any order.
- 01: downloaded artwork lives in `.scratch/demo-artwork/`; `scripts/demo-artwork.mjs` downloads and serves it (see the ticket's Answer).
- 02: the mock catalog's Album search treats `(artist:x* OR releasegroup:x*)` as matching either field (see the ticket's Answer).
- 03: the demo page is two sections of linked cards (`DemoSection`, `DemoCard` in `src/app/demo/page.tsx`); see the ticket's Answer.

## Issue order

| Ticket                                                                                                          | Blocked by | Status   |
| --------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Download demo artwork on first start](./issues/01-download-demo-artwork-on-first-start.md)                 | None       | resolved |
| [02: Find seeded Albums in demo search](./issues/02-find-seeded-albums-in-demo-search.md)                       | None       | resolved |
| [03: Rebuild the demo page from shared components](./issues/03-rebuild-the-demo-page-from-shared-components.md) | None       | resolved |
