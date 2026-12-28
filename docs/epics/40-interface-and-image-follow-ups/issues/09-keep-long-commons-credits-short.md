# 09: Keep long Commons credits short

**Type:** implementation

**What to build:** The fix for [27/03](../../27-artist-image-sources/issues/03-keep-long-commons-credits-short.md). The credit of a CC0 or public domain Artist image shows only its first line. CC BY and CC BY-SA credits stay whole. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The credits of the two files named in 27/03 are checked as Commons sends them. If their notes are on the same line as the name, the credit is cut at a fixed length instead, at a word's end and with an ellipsis; the Answer says which.
- [x] An empty first line is skipped.
- [x] Images stored before this change show the short credit too.
- [x] Tests cover each licence with a credit of several lines.

## Answer

A CC0 or public-domain credit is its first non-empty line, as Commons shows it; no fixed length is needed. Both files of 27/03 were checked in Commons' answer on 2026-12-27: their notes follow a `<br>` or the end of a paragraph, not the name on its line.

- `Elvis Presley promoting Jailhouse Rock.jpg`: "Metro-Goldwyn-Mayer, Inc." followed by `<br> Reproduction Number: …<br> Location: …`.
- `The Fabs.JPG`: `<p>United Press International (UPI Telephoto)<br></p>`, then "Cropping and retouching: …".

CC BY and CC BY-SA credits keep every line, joined with a space (before, two lines around a `<br>` without a space ran together).

Images stored before had lost the `<br>` breaks, so their first line cannot be found in the stored text. A stored CC0 or public-domain credit that does not end in a newline is therefore looked up again, only at the source it came from, so an image of another source never replaces it; new ones are stored with that newline as the mark. When the source answers that it has no accepted image any more, the stored image keeps its first stored line, with the mark, and is not looked up again. While the source fails, the image is shown the same way without the mark, and the next read tries again. (The review of the epic corrected this: before, a source without an accepted image was asked at every request, and all sources of the Artist were tried.) No migration or database recreation is needed. A browser that already cached an image keeps the old caption for up to a week, as the image's address only follows its bytes.

Tests seen failing before the change, in `tests/artist-image.test.ts`:

- "a CC0 or public-domain credit is only its first line": got the whole credit.
- "a CC BY or CC BY-SA credit of several lines stays whole": got the source's newlines in the credit.
- "a CC0 or public-domain image stored before shows the short credit" and "… while its source fails": got the stored long credit.
