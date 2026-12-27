# 12: Accept PDM-owner by its licence name alone

**Type:** implementation

**What to build:** `acceptedLicense` in `src/catalog/artist-image.ts` accepts the Commons licence name `PDM-owner` without a link, as it does "Public domain", shown as "Public domain" with a link to the Public Domain Mark that the app supplies. The lookup of the file page's external links (`prop=extlinks`) that [40/10](./10-accept-the-pdm-owner-licence-name.md) added for this case goes, with its tests. See the [spec](../spec.md).

**Blocked by:** 10

**Status:** claimed

Commons gives no licence link for `PDM-owner` files, so 40/10 accepted one only when its file page has the Public Domain Mark among its external links. In a sample of 200 files on 2026-12-27, 93 had it; the other 107 were refused, such as `File:Walter Flex.jpg` and `File:HMS Ulven.jpg`.

Decided with the user on 2026-12-27: the licence name `PDM-owner` alone is enough.

- [ ] A `PDM-owner` file with no licence link is accepted, shown as "Public domain" and linked to `https://creativecommons.org/publicdomain/mark/1.0/`, whatever its file page links.
- [ ] The file page's external links are no longer asked for or read.
- [ ] Other names that start with "PDM" are still refused.
- [ ] The Answer says when an Artist image that was refused before is tried again, and 40/10's Answer says that 40/12 replaced its rule.
