# 12: Accept PDM-owner by its licence name alone

**Type:** implementation

**What to build:** `acceptedLicense` in `src/catalog/artist-image.ts` accepts the Commons licence name `PDM-owner` without a link, as it does "Public domain", shown as "Public domain" with a link to the Public Domain Mark that the app supplies. The lookup of the file page's external links (`prop=extlinks`) that [40/10](./10-accept-the-pdm-owner-licence-name.md) added for this case goes, with its tests. See the [spec](../spec.md).

**Blocked by:** 10

**Status:** resolved

Commons gives no licence link for `PDM-owner` files, so 40/10 accepted one only when its file page has the Public Domain Mark among its external links. In a sample of 200 files on 2026-12-27, 93 had it; the other 107 were refused, such as `File:Walter Flex.jpg` and `File:HMS Ulven.jpg`.

Decided with the user on 2026-12-27: the licence name `PDM-owner` alone is enough.

- [x] A `PDM-owner` file with no licence link is accepted, shown as "Public domain" and linked to `https://creativecommons.org/publicdomain/mark/1.0/`, whatever its file page links.
- [x] The file page's external links are no longer asked for or read.
- [x] Other names that start with "PDM" are still refused.
- [x] The Answer says when an Artist image that was refused before is tried again, and 40/10's Answer says that 40/12 replaced its rule.

## Answer

`PDM-owner` is accepted by its name, shown as "Public domain" with the app's link to the Public Domain Mark. The file page's external links are no longer asked for. A licence link other than the Mark still refuses the file, as it did under 40/10 and as a link to another licence does for "Public domain"; Commons sends none for these files.

A refused image was never stored: only a found image is written to `cached_artist_images`, the image route answers 404 with `no-store`, and the browser keeps no "missing" entry in its image cache. So an Artist whose image was refused is looked up again the next time its image is shown, such as on the next visit to the Artist page. No stored data needs changing. An Artist that already has another accepted image stored keeps it, as stored images are not looked up again.

Test seen failing before the change, in `tests/artist-image.test.ts`: "a PDM-owner image is a public-domain image that links the Public Domain Mark" got no image (`undefined` instead of `'Public domain'`). The two refusal tests passed before too.
