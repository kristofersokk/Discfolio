# 01: Generate Zod schemas from the MusicBrainz OpenAPI files

**Type:** implementation

**What to build:** A maintainer can download the MusicBrainz OpenAPI files from apis.io with one npm script and generate a committed module of Zod 4 schemas with another. An overlay applied before generation corrects known gaps, and a test fails when the committed output differs from what the generator produces.

**Blocked by:** None (can start immediately). Epic 09 must be resolved first.

**Status:** resolved

- [x] A download script fetches the apis.io OpenAPI files for releases, release groups, artists and URLs into a committed directory; no key is needed.
- [x] A generate script produces a committed TypeScript module of Zod 4 schemas with an existing generator that supports Zod 4 (start with `@hey-api/openapi-ts` and its Zod plugin); record the choice in the Answer.
- [x] A committed overlay adds `release-events`, `aliases` and anything else found missing or wrong, each correction commented with its evidence.
- [x] Generated files are excluded from lint and format, or formatted during generation, so the checks pass.
- [x] A test runs the generator on the committed files and overlay and fails on any difference from the committed output.
- [x] The MusicBrainz client is not changed yet.

## Answer

- **Generator:** `@hey-api/openapi-ts` 0.99.0 with its `zod` plugin (Zod 4 is
  its default target), pinned exactly so that the output is stable. It is the
  spec's starting candidate and generates one module of named component
  schemas (`zRelease`, `zReleaseGroup`, `zArtist`, …) and response schemas
  (`zBrowseOrSearchReleasesResponse`, …). It builds code with the TypeScript
  compiler API, which TypeScript 7 no longer ships, so
  `scripts/generate-musicbrainz-schemas.mjs` redirects its `typescript`
  import to `@typescript/typescript6` with a `registerHooks` resolve hook;
  the project stays on TypeScript 7. Its dependencies had audit advisories
  (cross-spawn, js-yaml, semver), fixed with `overrides` scoped to
  `@hey-api/openapi-ts` in `package.json`; see follow-up
  [05](./05-revisit-the-schema-generator-workarounds.md).
- **Download:** `npm run musicbrainz:download` fetches, over plain HTTPS and
  without a key,
  `https://artifacts.apis.io/musicbrainz/openapi/musicbrainz-{releases,release-groups,artists,urls}-api-openapi.yml`
  (found through the apis.io catalog) into `openapi/musicbrainz/apis-io/` as
  `releases.yml`, `release-groups.yml`, `artists.yml` and `urls.yml`. It
  writes nothing unless every file downloads and parses as OpenAPI. The files
  are OpenAPI 3.2.0, `x-last-validated: 2026-05-29`, committed byte for byte
  and excluded from Oxfmt.
- **Generate:** `npm run musicbrainz:generate` merges the four files (their
  shared components are identical; a component that differs is an error),
  applies `openapi/musicbrainz/overlay.yml` as a JSON Merge Patch (RFC 7386,
  chosen over the OpenAPI Overlay format because it needs no JSONPath
  library and stays readable in YAML), orders the schemas so that only the
  `relations` and `releases` back references are generated as
  `z.lazy((): any => …)`, and writes `src/catalog/musicbrainz-schemas.gen.ts`
  formatted with the project's Oxfmt settings. Lint and format pass on it
  without exclusions.
- **Overlay corrections**, each commented with its evidence: the MusicBrainz
  server's JSON serializers
  (`lib/MusicBrainz/Server/WebService/Serializer/JSON/2/*.pm`), Picard's
  generated attribute list and the MusicBrainz API docs. The live service
  answered every request with 503 while this was built, so no live responses
  were recorded.
    - Release: added `release-events` (new `ReleaseEvent`: `date`, nullable
      `area`) and `aliases`; `text-representation` language and script,
      `label-info[].label`, and media `format` and `format-id` are
      nullable; media gained `track-offset`, `pregap` and `data-tracks`;
      `artist-credit` uses a new `ArtistCredit` component.
    - Release Group, Track and Recording: `artist-credit` was an untyped
      object and is now `ArtistCredit`. Track and Recording `length` are
      nullable.
    - Artist `type-id`, `area`, `begin-area` and `end-area`; Area
      `type-id`; Label `area`; LifeSpan `begin`; Rating `value`: all
      nullable. Alias gained `type-id` and `ended`.
    - Enums of type lists that MusicBrainz extends (Release `status`, Release
      Group `primary-type`, Artist `type` and `gender`, Area and Label
      `type`) are open strings: the status enum already lacked Expunged.
    - `/release-group` had no response schema: added
      `BrowseReleaseGroupsResponse` and `SearchReleaseGroupsResponse`.
      Browse and search responses now require their counts and lists, and the
      url-list comes first and requires `url-count` and `urls`. Without
      that, every browse-or-search union matched the all-optional browse
      schema first and stripped search fields.
- Not corrected, because Discfolio does not read them: Relation's
  `source-credit`, `attribute-ids`, `attribute-values` and
  `ordering-key`, and other entities' aliases.
- **For 02:** use `zBrowseReleasesResponse` and the other single schemas, or
  the now-exclusive unions. Fields reached through `relations` or
  `releases` are typed `any`; narrowed schemas should redefine the ones they
  use. The generated schemas use `z.object`, which strips unknown keys.
- **Tests:** `tests/musicbrainz-openapi.test.ts` covers the download script
  against a local server, the generator's refusal of conflicting files, and
  the generation check, which fails when the committed module differs from
  the generator's output. `tests/musicbrainz-schemas.test.ts` checks each
  correction with responses shaped as the serializers produce them.
  `docs/development.md` has a "MusicBrainz schemas" section, and
  `docs/conventions.md` asks for corrections in the overlay.
- The MusicBrainz client is unchanged.
- `tests/artist-browser.test.ts` failed in two of three runs here, unrelated
  to this ticket: its second visit clicked the card's link, whose centre was
  below the 300-pixel viewport, so Playwright scrolled 181 pixels before the
  click and the page remembered that position. It now clicks the artwork, as
  the first visit does, and passed four runs in a row.
