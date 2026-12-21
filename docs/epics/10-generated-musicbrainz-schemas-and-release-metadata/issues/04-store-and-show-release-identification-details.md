# 04: Store and show Packaging, disambiguation, barcode, labels, release events, status and data quality

**Type:** implementation

**What to build:** Release cards show Packaging and disambiguation where present, and metadata tables show the barcode, labels with catalog numbers, every release event (country and date), status and data quality, each with its provenance. Collector corrections to these details survive a refresh.

**Blocked by:** 03: Store and show discs, track counts and the tracklist fingerprint.

**Status:** claimed

- [x] Store Packaging, disambiguation, barcode, labels with catalog numbers, release events, status and data quality as catalog values; do not store ASIN, language, script, aliases, disc IDs or cover-art flags.
- [x] Add the columns to the baseline migration in place and update the generated schema snapshot.
- [ ] Cards show Packaging and disambiguation; metadata tables show every stored field with provenance; missing details show as unknown.
- [x] Route tests cover a Release with all of these fields, a failed refresh keeping them, and a collector correction surviving a refresh.
- [ ] A browser test, or demo-mode visual review with screenshots recorded in the Answer, shows the new details on Release cards.

## Answer

In progress: the data part is done; the Release card design waits for the
user's choice, so the ticket stays `claimed`.

- **Stored model** (`catalog_releases`, added to `001-create-schema` in
  place): `packaging`, `disambiguation`, `barcode` and `quality` (text),
  `labels` (JSON, `{ id, name, catalogNumber }` per label-info entry) and
  `release_events` (JSON, `{ country, date }` per event, the country being
  the area's first ISO 3166-1 code, such as `XE`), all nullable. Each is also
  a catalog value in `metadata_values` with per-source provenance (ADR 0002),
  so a `user` correction wins after a refresh; `status` already was. Empty
  strings and empty lists from MusicBrainz are unknown (null). A refresh
  writes only known values. ASIN, language, script, aliases, disc IDs and
  cover-art flags are not stored.
- **Request.** `browseReleases` already asked for `labels`; it now reads
  Packaging, disambiguation, barcode, `label-info`, `release-events` and
  `quality` through `releaseIdentification` in `src/catalog/musicbrainz.ts`.
  `release-events` comes from the overlay of 01.
- **API.** `catalogReleaseSchema` gains `packaging`, `disambiguation`,
  `barcode`, `labels`, `releaseEvents` and `quality` (default `null`).
- **Metadata table** (existing style): Packaging, Disambiguation, Barcode,
  Labels (`Human Re Sources, TMMCHLP01`; `[none]` reads "no catalog
  number"), Release events (`Europe, 2026-03-27`) and Data quality
  (`Normal`) rows with their origin. Status, Packaging, Barcode, Labels,
  Release events and Data quality without any value show as `Unknown` with
  origin `None`; a missing disambiguation is left out, because most Releases
  have none.
- **Card design candidates** (temporary, in
  `src/app/albums/[id]/release-card-candidates.tsx`; choose with
  `?releaseCard=a|b|c` on an Album page, A by default): A separate text lines,
  B a small labelled list, C chips with the disambiguation under the title.
  Each also covers 03's disc and track line (follow-up 09). Cards fall back to
  the packaging inferred from format descriptions while MusicBrainz has none.
- **Demo.** The RAYE marigold yellow vinyl and CD carry their MusicBrainz
  Packaging, disambiguation, barcode, label and quality in the seed and in
  the demo catalog server; other preview Releases have them unknown.
- **Tests.** `tests/release-metadata.test.ts`: a multi-disc vinyl with every
  field and two extra events and labels; a Release without these details; a
  failed refresh keeping them; a refresh without them keeping the stored ones
  and taking changed ones; collector corrections surviving a refresh. The
  missing-`label-info` 502 case was already covered by 03.
  `tests/release-discovery-browser.test.ts` checks the new metadata rows.
- **Follow-ups:** [10](./10-decide-how-to-show-musicbrainz-none-values.md)
  (MusicBrainz "none" values and the packaging inference) and
  [11](./11-keep-the-release-actions-menu-beside-long-titles.md) (the actions
  menu wraps under long titles on phones; it did so before 04).
- `tests/exact-release-browser.test.ts` looked for the one `Unknown` text in
  a metadata table, which the new unknown rows made ambiguous. It now looks
  in the row of the Release it checks; the assertion is unchanged.
- Checks, with the integration tip already merged (no new commits):
  `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`
  (152 passed, 0 failed), `npm run build` and `npm run test:standalone`
  pass.
