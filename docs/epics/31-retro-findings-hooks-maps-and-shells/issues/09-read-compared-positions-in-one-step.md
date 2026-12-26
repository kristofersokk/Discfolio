# 09: Read compared positions in one step

**Type:** implementation

**What to build:** Browser tests read positions that they compare in one `evaluate`, so a page that moves between two reads cannot fail them. In 34/01 a test in `releases-loading-browser.app.test.ts` read a heading and a line with two `boundingBox()` calls, content that loaded above moved the row in between, and the full check failed. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The pairs in `browser.app.test.ts` (the first two cards; the artwork frame and its skeleton) and `exact-release-browser.app.test.ts` (the artwork and the heading) are read in one step.
- [ ] Every other `boundingBox()` in the app tests has been looked at, and pairs that are compared are changed too. The Answer lists those left and why they are safe.
- [ ] The [testing rules](../../../conventions/code.md#testing) say to read positions that are compared in one `evaluate`, with the reason.
