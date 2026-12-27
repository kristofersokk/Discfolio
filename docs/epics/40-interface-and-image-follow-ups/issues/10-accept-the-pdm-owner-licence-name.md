# 10: Accept the PDM-owner licence name

**Type:** implementation

**What to build:** The work of [27/04](../../27-artist-image-sources/issues/04-decide-on-the-pdm-owner-licence-name.md). `acceptedLicense` in `src/catalog/artist-image.ts` accepts the Commons licence name `PDM-owner`, shown as "Public domain" with a link to the Public Domain Mark. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] It is accepted only with a link to `creativecommons.org/publicdomain/mark/1.0`, as Commons sends it; the Answer records the link of a real file.
- [ ] Other names that start with "PDM" are still refused.
- [ ] The [spec of epic 27](../../27-artist-image-sources/spec.md) stays as it is; the glossary needs no change.
