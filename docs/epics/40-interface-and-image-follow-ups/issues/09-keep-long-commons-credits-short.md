# 09: Keep long Commons credits short

**Type:** implementation

**What to build:** The fix for [27/03](../../27-artist-image-sources/issues/03-keep-long-commons-credits-short.md). The credit of a CC0 or public domain Artist image shows only its first line. CC BY and CC BY-SA credits stay whole. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The credits of the two files named in 27/03 are checked as Commons sends them. If their notes are on the same line as the name, the credit is cut at a fixed length instead, at a word's end and with an ellipsis; the Answer says which.
- [ ] An empty first line is skipped.
- [ ] Images stored before this change show the short credit too.
- [ ] Tests cover each licence with a credit of several lines.
