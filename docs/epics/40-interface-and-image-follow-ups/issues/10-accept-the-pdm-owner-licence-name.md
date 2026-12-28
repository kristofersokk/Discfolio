# 10: Accept the PDM-owner licence name

**Type:** implementation

**What to build:** The work of [27/04](../../27-artist-image-sources/issues/04-decide-on-the-pdm-owner-licence-name.md). `acceptedLicense` in `src/catalog/artist-image.ts` accepts the Commons licence name `PDM-owner`, shown as "Public domain" with a link to the Public Domain Mark. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] It is accepted only with a link to `creativecommons.org/publicdomain/mark/1.0`, as Commons sends it; the Answer records the link of a real file.
- [x] Other names that start with "PDM" are still refused.
- [x] The [spec of epic 27](../../27-artist-image-sources/spec.md) stays as it is; the glossary needs no change.

## Answer

`PDM-owner` is accepted and shown as "Public domain", linking the Public Domain Mark.

The ticket assumed that Commons sends the Mark as the licence link. It does not: none of 200 sampled files had a `LicenseUrl`, because the template sets no licence link (checked on 2026-12-27). The link Commons does send is among the file page's external links, so the loader now asks for those too (`prop=extlinks`) and requires `https://creativecommons.org/publicdomain/mark/1.0/` there, or as the licence link if Commons ever sends one. Another licence link refuses the file.

A real file: [`File:Hyginus 'Gene' Leon (cropped).jpg`](<https://commons.wikimedia.org/wiki/File:Hyginus_%27Gene%27_Leon_(cropped).jpg>), with no `LicenseUrl` and the external link `https://creativecommons.org/publicdomain/mark/1.0/`. Only 93 of the 200 files have that link; the rest stay refused, which is [12](./12-half-of-the-pdm-owner-files-have-no-mark-link.md).

Test seen failing before the change, in `tests/artist-image.test.ts`: "a PDM-owner image is a public-domain image that links the Public Domain Mark" got no image. The two refusal tests passed before too, as every `PDM` name was refused then.

[12](./12-half-of-the-pdm-owner-files-have-no-mark-link.md) replaced this rule on 2026-12-27: the licence name `PDM-owner` alone is enough, and the file page's external links are no longer asked for.
