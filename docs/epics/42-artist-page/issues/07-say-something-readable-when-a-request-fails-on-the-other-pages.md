# 07: Say something readable when a request fails on the other pages

**Type:** bug

**Status:** needs-triage

**Found in:** [05](./05-say-something-readable-when-the-eligibility-check-times-out.md), which fixed it on the Artist page.

The other pages show the message of whatever was thrown (`caught instanceof Error ? caught.message : …`). When the app cannot be reached, that is the browser's own "Failed to fetch", in English and different in each browser, without saying what failed or what to do. An answer in an unexpected form can show a raw list of validation errors where the answer is read with `parse`.

Found by reading the code, not tried on each page: the Library and Wishlist (`src/app/library.tsx`), search (`src/app/search/search.tsx`), the Album page (`src/app/albums/[id]/detail.tsx`, which reads the Editions with `parse`), corrections (`errorMessage` in `edition-corrections.tsx`) and every action that uses `notifyError` in `src/app/toasts.tsx`.

The Artist page now makes its requests through `request` in `src/app/artists/[id]/discography.tsx`, which throws a sentence instead. It could become a shared helper.

To see it, open a page, stop the app and use Retry or a save.
