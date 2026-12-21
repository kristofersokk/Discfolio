# 02: Validate MusicBrainz responses with the generated schemas

**Type:** implementation

**What to build:** The MusicBrainz client validates every response with the generated schemas instead of hand-written field checks. Each request declares its `inc` list side by side with a schema narrowed from the generated one that makes the matching fields required, so a forgotten include fails loudly. Behaviour seen through the routes is unchanged.

**Blocked by:** 01: Generate Zod schemas from the MusicBrainz OpenAPI files.

**Status:** resolved

- [x] Replace the hand-written field checks with the generated schemas; client return types stay domain-shaped and callers never receive raw MusicBrainz objects.
- [x] Each request function defines its `inc` value and narrowed schema together.
- [x] Unknown keys are ignored; an invalid optional field becomes unknown and is logged; a missing field the narrowed schema requires is an error for that response.
- [x] Existing route tests with the fake MusicBrainz server pass unchanged; new tests cover an extra unknown field, an invalid optional field and a missing required included field.

## Answer

- **Requests.** Every request function in `src/catalog/musicbrainz.ts` has a
  definition right above it: its `inc` value, a schema narrowed from the
  generated one, a label for logs and the error it reports.
  `requestValidated` sets the `inc` parameter from the definition and parses
  the response with the definition's schema, so the include and the fields
  it requires cannot drift apart. The narrowed schemas `extend` or `pick`
  the generated ones (`zReleaseGroup`, `zRelease`, `zArtist`,
  `zArtistCredit`, `zRelation`, and the browse and search responses) and
  make required what Discfolio reads: the IDs, titles and names, the counts
  and lists, `artist-credit` with `inc=artist-credits`, `release-group`
  with `inc=release-groups` and `relations` with `inc=url-rels`. The
  `relations` and `releases` fields, typed `any` by the generator, are
  redefined with `zRelation` and `zRelease`.
- **Searches.** MusicBrainz searches ignore `inc` and always return media and
  the Release Group, so the Release search keeps them optional: a Release
  without media still has unknown formats. The Release Group search's
  per-group `count` is search-only and declared in the narrowed schema.
- **Lenient parsing.** `src/catalog/musicbrainz-response.ts` parses with the
  schema, which strips unknown keys. For each issue it drops the invalid
  value, whether a property or a list item such as a `null` medium, or for
  a missing value the property of the object that lacks it, logs it with
  `console.warn`, and parses again. An optional field so becomes unknown,
  and an incomplete optional object is dropped whole. A list item that
  lacks a required field takes its whole list with it, so a Release without
  an ID still fails its page. Once a required top-level field is missing, it
  logs with `console.error` and the request throws its 502 `CatalogError`.
- **Return types** are unchanged and domain-shaped; the hand-written
  `record` checks are gone.
- **Kept leniencies**, recorded as follow-up
  [06](./06-drop-pre-schema-leniencies-from-narrowed-schemas.md): MBIDs use
  `albumIdSchema`, not the generated version 4 `zMbid`, because the
  fixtures use other UUIDs; and a Release's own `primary-type` and
  `secondary-types` are still read.
- **Changed behaviour,** by design: a Release Group lookup without
  `artist-credit` is now an error rather than incomplete credits; so is an
  artist Release browse without `release-group`, or a discography page with
  a non-Album group without credits. `tests/eligibility.test.ts`'s fake
  server answered the artist Release browse without the `release-group` it
  was asked for; its fixture now returns it. No assertions changed.
- **Tests:** `tests/musicbrainz-validation.test.ts` covers unknown fields
  ignored without logs, invalid optional fields (a country, a `null`
  medium, a medium's format, secondary types) becoming unknown and logged by path, and a
  Release Group lookup without `artist-credit` and an Artist lookup
  without `relations` failing with 502 and an error log.
- `tests/browser.test.ts` "refresh is explicit and preserves collector
  corrections" failed once here, unrelated to this ticket: after a reload it
  checked that the hero artwork had loaded as soon as the image was visible.
  It now waits for the image to load or fail before the same assertion; the
  unchanged test passed two runs in a row alone.
