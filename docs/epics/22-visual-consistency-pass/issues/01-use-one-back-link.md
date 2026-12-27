# 01: Use one back link

**Type:** implementation

**What to build:** One shared "← Back" link on every detail page returns to the previous page in the app, falling back to Library.

**Blocked by:** None

**Status:** resolved

- [x] Browser tests go back to Search, Library and an Artist.
- [x] Album and Artist pages show the same link.

## Answer

The Album and Artist pages, and their pages for an invalid ID, share `BackLink` (`src/components/molecules/back-link.tsx`), with the look the Album page's link had. It is in the component gallery.

- The way back is in the URL: every link to an Album or Artist carries the path of the page it is on in `returnTo`, that page's own `returnTo` included. It therefore survives a reload, and each step back leaves one page fewer, so an Album and an Artist that link to each other do not loop.
- A page opened directly, or with a `returnTo` that is not a page of the app, goes back to the Library. It was Search before.
- A way back longer than 2,000 characters drops its oldest pages, because the server refuses very long URLs. After those steps the link opens the Library.
- The `fromArtist` parameter is gone, since `returnTo` already names the Artist. The demo page's links no longer pass `/demo`, which was never accepted.
- `album-navigation.ts` is now `detail-navigation.ts`, with `artistHref` beside `albumHref`.

Seen failing first: all six cases of `tests/back-link-browser.app.test.ts` against the old source, each because the Artist page has no link named "Back" (it had "Back to search"). The cases of `tests/detail-navigation.test.ts` were written with the module and not seen failing.

`tests/phone-navigation-browser.app.test.ts` measured cards while the list animation still moved them, which the slightly taller link exposed; it now waits for the animation.

Screenshots from the demo:

- Artist page: [1280](../screenshots/22-01/22-01-artist-1280.png), [390](../screenshots/22-01/22-01-artist-390.png)
- Album page: [1280](../screenshots/22-01/22-01-album-1280.png), [390](../screenshots/22-01/22-01-album-390.png)
