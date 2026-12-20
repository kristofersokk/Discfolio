# 03: Remove Discogs configuration and documentation

**Type:** implementation

**What to build:** The app starts and works with no Discogs credentials or configuration, and the current documentation describes a MusicBrainz-only product. Discogs research and the Discogs API integration reference are deleted. Earlier epics and their issues are left untouched.

**Blocked by:** 02: Keep Discogs-only Copies and wishes as Edition and Format, and drop stored Discogs data.

**Status:** resolved

- [x] Remove Discogs environment variables from configuration loading, Docker files and environment documentation.
- [x] Delete the Discogs research documents and the Discogs API integration reference.
- [x] Remove Discogs from the architecture, API, database, deployment, roadmap and user-guide docs.
- [x] A search of code, configuration, scripts, tests and docs outside `docs/epics/` and ADR 0004 finds no mention of Discogs outside the exceptions listed in the Answer; record the command in the Answer.
- [x] Every check in `docs/conventions.md` passes locally.

## Answer

- Configuration: nothing left to remove. `DISCOGS_CONSUMER_KEY` and
  `DISCOGS_CONSUMER_SECRET` were read only in `src/catalog/discogs.ts`, which
  01 deleted. No tracked `.env*` file, `Dockerfile`, `docker-compose.yml`,
  script or deployment and development doc mentions Discogs.
- Deleted `docs/research/discogs-catalog.md` and
  `docs/research/discogs-api/integration-reference.md`.
- Docs: `docs/api.md` drops the Discogs selections endpoint.
  `docs/architecture.md` replaces the Discogs-selection and reconciliation
  bullets with one line: Releases come from MusicBrainz only (ADR 0004).
  `docs/roadmap.md` drops the Discogs terms review and the
  MusicBrainz-before-Discogs precedence. `docs/user-guide.md` drops the
  Discogs attribution and Discogs Release card paragraphs.
  `docs/database.md` describes migration 017: what happens to Copies and
  wishes of Discogs-only Releases, and that Discogs-only Releases and stored
  Discogs IDs and values are deleted. No deployment doc or user-guide section
  described Discogs configuration.
- Tests: `tests/metadata-provenance.test.ts` used `discogs` only as an
  example of a rejected source; it now uses `other-catalog`.
- Final search (tracked files):

    ```sh
    git grep -n -i discogs -- . ':!docs/epics' ':!docs/adr/0004-musicbrainz-only-catalog.md'
    ```

    Remaining hits are allowed exceptions:
    - `migrations/017-keep-musicbrainz-catalog-data.ts` (22) and
      `tests/musicbrainz-only-data.test.ts` (42): the migration must name the
      `discogs` key to clean old databases, and its test seeds that data.
    - `docs/database.md` (5): describes migration 017.
    - `tests/release-discovery-browser.test.ts` (5) and
      `tests/exact-release-browser.test.ts` (3): guards that the page sends
      no Discogs requests and shows no Discogs text or menu items.

    Spec 09's migration squash should drop 017, its test and its
    `docs/database.md` paragraph, leaving only the browser guards.

- Checks: see the commit for this ticket; `npm run format:check`,
  `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and
  `npm run test:standalone` pass locally.
