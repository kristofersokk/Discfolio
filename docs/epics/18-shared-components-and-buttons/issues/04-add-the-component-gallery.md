# 04: Add the component gallery

**Type:** implementation

**What to build:** A gallery page shows every shared component in all its variants and states. It works in dev and demo mode, is not found in production builds, and `npm run shot` can capture it.

**Blocked by:** 03

**Status:** resolved

- [x] The gallery lists Button in every variant, size, icon layout, pending and disabled.
- [x] A production build returns not found for it.
- [x] A screenshot of it is attached to the Answer.

## Answer

The gallery is the route `/gallery` (`src/app/gallery/page.tsx`). It is
available when `NODE_ENV` is not `production` (dev, `npm run demo`) or when
`DISCFOLIO_DEMO_MODE=1`, and calls `notFound()` otherwise
(`src/app/gallery/availability.ts`). The demo page links to it in a
"Developer tools" section. Add a `<Component title=...>` section to the page
when a component becomes shared.

The Button section lists Variants, Sizes (every variant at sm, md, lg and
inherit), Icon layouts, Icon only (every variant at the three icon sizes),
Pending, Disabled and As a link (link, link variant, disabled link).

Tests: `tests/component-gallery-browser.test.ts` renders it in demo mode,
follows the demo page link and checks every group by role and name; a second
test runs `next build` and `next start` (into `.next-prod`) and expects 404 for
`/gallery`. `tests/demo-page-browser.test.ts` now expects the new card.
Capture: `npm run shot -- --recipe component-gallery` (documented in
`docs/development.md`). The new `.next-gallery` and `.next-prod` build folders
are git- and docker-ignored.

![Gallery desktop](../screenshots/18-04/18-04-gallery-desktop-1280.png)

![Gallery phone](../screenshots/18-04/18-04-gallery-phone-390.png)
