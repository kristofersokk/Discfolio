# 09: Read compared positions in one step

**Type:** implementation

**What to build:** Browser tests read positions that they compare in one `evaluate`, so a page that moves between two reads cannot fail them. In 34/01 a test in `releases-loading-browser.app.test.ts` read a heading and a line with two `boundingBox()` calls, content that loaded above moved the row in between, and the full check failed. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The pairs in `browser.app.test.ts` (the first two cards; the artwork frame and its skeleton) and `exact-release-browser.app.test.ts` (the artwork and the heading) are read in one step.
- [x] Every other `boundingBox()` in the app tests has been looked at, and pairs that are compared are changed too. The Answer lists those left and why they are safe.
- [x] The [testing rules](../../../conventions/code.md#testing) say to read positions that are compared in one `evaluate`, with the reason.

## Answer

`tests/support/read-boxes.ts` reads several locators' boxes in one `evaluate`. Like `boundingBox()` it waits for each element to exist and gives `null` for one without a box. The [testing rules](../../../conventions/code.md#testing) now ask for it.

Changed to one step:

- `browser.app.test.ts`: the first two cards; the artwork frame and its skeleton.
- `exact-release-browser.app.test.ts`: the artwork, heading, first action button and Formats line, which were four reads.
- `artwork-transition-browser.app.test.ts`: the three Edition actions that share a row. `Promise.all` over `boundingBox()` was still three reads.
- `releases-loading-browser.app.test.ts`: the picker's format tabs and first skeleton row.

Left as they are:

- One box compared only with itself or with a fixed number: the visually hidden checks (`browser`, `releases-loading`, `release-discovery`), the square card artwork (`browser`) and Edition artwork (`edition-selection`), the cover skeleton (`release-discovery`), the Library dialog inside the window (`browser`), each 32 px button (`release-row-actions`, `artwork-transition`) and the desktop skeleton button (`releases-loading`).
- The phone skeleton title (`releases-loading`): only asserted to exist.
- The Save button's width before and during the save (`browser`): the two states are what is compared, so they cannot be one read, and content that moves the button does not change its width.

The `getBoundingClientRect()` and `scrollY` reads split over `evaluate` calls in `artist-browser.app.test.ts` compare a position before leaving a page with the one after returning or scrolling, so they cannot be one read either. The other `getBoundingClientRect()` comparisons already read inside one `evaluate`.
