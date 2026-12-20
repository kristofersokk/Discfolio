# 01: Generate Zod schemas from the MusicBrainz OpenAPI files

**Type:** implementation

**What to build:** A maintainer can download the MusicBrainz OpenAPI files from apis.io with one npm script and generate a committed module of Zod 4 schemas with another. An overlay applied before generation corrects known gaps, and a test fails when the committed output differs from what the generator produces.

**Blocked by:** None (can start immediately). Epic 09 must be resolved first.

**Status:** ready-for-agent

- [ ] A download script fetches the apis.io OpenAPI files for releases, release groups, artists and URLs into a committed directory; no key is needed.
- [ ] A generate script produces a committed TypeScript module of Zod 4 schemas with an existing generator that supports Zod 4 (start with `@hey-api/openapi-ts` and its Zod plugin); record the choice in the Answer.
- [ ] A committed overlay adds `release-events`, `aliases` and anything else found missing or wrong, each correction commented with its evidence.
- [ ] Generated files are excluded from lint and format, or formatted during generation, so the checks pass.
- [ ] A test runs the generator on the committed files and overlay and fails on any difference from the committed output.
- [ ] The MusicBrainz client is not changed yet.
