# Discfolio

[![CI](https://github.com/kristofersokk/Discfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/kristofersokk/Discfolio/actions/workflows/ci.yml)

Discfolio aims to help track physical and digital music collections and explore
prices for LPs and CDs. Search MusicBrainz artists and albums and save standard or named
editions to a local Library or Wishlist; price search has not been implemented yet.

For most people, [Discogs](https://www.discogs.com/) is the recommended choice:
Discfolio is rudimentary by comparison. Discfolio is intended for people who
want to self-host their collection. There are no plans to offer a hosted service;
the intended distribution is through Docker Hub.

Discfolio's main advantages are self-hosting with locally available offline
data, and tracking digital media alongside physical media. Digital media
syncing is not available yet.

## Project documentation

- [Vision](docs/vision.md): purpose, goals, and non-goals.
- [Roadmap](docs/roadmap.md): prototype priorities and open questions.
- [Glossary](docs/glossary.md): agreed domain terminology.
- [Architecture](docs/architecture.md): the current system.
- [Decisions](docs/decisions/README.md): significant decisions and their rationale.
- [Development conventions](docs/conventions.md): coding, testing, accessibility,
  and database practices.

The project is currently a solo prototype. Track work in the roadmap and
commits; GitHub issues and pull requests are not required.

Search accepts combined artist and album words or separate advanced fields;
open a result and choose Editions before saving Library or Wishlist selections.
The standard Edition appears first, followed by named Editions alphabetically.
Add a named Edition manually when the catalog is incomplete. Selection changes
are not recorded until **Save selections** is pressed.
The Artist tab searches names and aliases. Open an artist or an identifiable
album credit to browse their album-level discography. Discographies load
automatically, indicate when results are incomplete, and sort by release year.
For an unspecified Release, select at least one Library Format; each selected
Format creates one Copy. Wishlist Formats are optional: an empty selection means
any Format is acceptable.
To identify a particular issuing, select an Edition and open **Choose exact
Releases**. The list includes its Releases and Unclassified Releases, including
those with unknown Formats. Select multiple Releases if needed; a multi-Format
Release is one selection. Choosing an exact Release does not add an unspecified
entry unless you also choose Formats or explicitly add one.
Wishlist entries remain independent of ownership, including for owned formats.
When adding to the Library, optionally remove a matching Edition or exact
Release wish. Existing multiple Copies are disclosed and preserved by ordinary
edits; removing an exact Release requires confirmation and removes all its
Copies.
Album and Edition Library and Wishlist controls show aggregate membership.
An inactive control opens the selection editor; an active control removes only
that list at the indicated scope, after confirmation. Use the three-dot actions
to edit selections or choose exact Releases without removing the whole scope.
Unclassified Releases are available in the Album editor. Removing the last
collection entry retains the ordinary catalog cache and, currently, cached artwork.
Named Editions can be created without selecting a Release and saved with
independent Formats. Names are unique within each album
ignoring case and surrounding whitespace.
Catalog Release Formats describe the catalog issuing, not personal ownership.
The Releases section groups issuings by Format (including Unknown) and orders
them newest first, with incomplete dates and alphabetical ties handled
consistently. Explicitly named catalog Editions can be suggested before saving;
ambiguous Releases remain unclassified.
Personal released-Format evidence is not stored; owned music is represented by
Library selections and Copies.
Digital means owned or downloaded music, not streaming access alone. Saved
album details and formats remain available when MusicBrainz is offline.
Unsaved cover art is requested directly from the Cover Art Archive by the
browser, not stored in an application artwork cache. Artwork successfully
retrieved for saved albums is stored in SQLite and remains available offline.
Edition artwork uses an associated release when available, falling back to the
album cover. Removing a normalized selection retains cached artwork.
Missing images do not block saving; artwork service and storage failures are
reported separately from missing images.
Opening an album starts Release discovery without adding it to either list.
Cached and incremental results remain usable while discovery continues;
completed discovery is fresh for 30 days. Incomplete or failed discovery can
be retried without losing shown results. The Release refresh icon forces a
new discovery without refreshing unrelated metadata.
Manual Edition entry remains available without choosing a Release. For a saved
album, **Refresh catalog metadata** separately updates saved source details and
artwork. Refresh preserves personal edition names, release assignments,
ownership, and wishes. Previously saved information remains available offline.

The endpoint accepts `GET /api/albums/search?q=artist+album` or separate
`artist` and `album` parameters. Its response contains `albums` and a
`nextOffset` for requesting another page. Requests are rate-limited together
within the application server process and retry transient throttling with
backoff. Other applications sharing the same public IP can still trigger
MusicBrainz throttling.
Artist search uses `GET /api/artists/search?q=name`, while artist details and
discography pages use `/api/artists/{id}` and `/api/artists/{id}/albums`.

For isolated integration tests, `DISCFOLIO_MUSICBRAINZ_URL` can point to a
controlled MusicBrainz-compatible API root instead of the public service.
`DISCFOLIO_ARTWORK_URL` similarly overrides the Cover Art Archive root for
saved-artwork requests.

After a grilling session, once the shared understanding is confirmed, capture
agreed outcomes and important open questions in the relevant documents above.
Keep the interview tree temporary unless a lasting record is useful.

## Requirements

- Node.js 26 and npm

## Local development

```sh
npm ci
npx playwright install chromium
npm run db:migration:up
npm run dev
```

Open http://localhost:47183. The backend health endpoint is available at
http://localhost:47183/api/health. Set `PORT` to override the local default.

To check, test, and run a production build:

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run test:standalone
npm start
```

Oxlint checks JavaScript and TypeScript, including React and Next.js rules.
Oxfmt formats the project; run `npm run lint:fix` or `npm run format` to apply
fixes. Both run independently of the Next.js build.

GitHub Actions runs formatting, linting, type checking, tests, and a production
build on pushes and pull requests. `npm test` discovers tests automatically,
including browser tests that start an isolated application with a temporary
database and mocked catalog and artwork services. On Linux, Playwright may
also require system libraries; `npx playwright install --with-deps chromium`
installs them.

For local production runs, `npm start` copies `public` and `.next/static` into
the standalone output before starting the server.

## Theme

The Tailwind theme lives in [src/app/theme.css](src/app/theme.css) and is
imported by the global stylesheet. Use its semantic color utilities, such as
`bg-background`, `bg-surface`, `bg-muted`, `text-foreground`,
`text-muted-foreground`, `text-brand`, and `border-border`, to keep the
interface consistent. Brand emphasis is separate from the `accent` and
`muted` surface tokens.
The `font-sans` utility uses Inter, downloaded at build time and self-hosted
through Next.js. Building requires access to Google Fonts.

## UI components

shadcn/ui uses Base UI primitives and the existing Tailwind theme. Add
components with `npx shadcn@latest add <component>`; generated source lives in
`src/components/ui` and is maintained in this repository. Review generated
source and theme changes before accepting them. Shared class merging lives in
`src/lib/utils.ts`.

## Docker

With Docker and Docker Compose installed:

Before the first start and after upgrades that add migrations, back up existing
data and run the migrations explicitly:

```sh
docker compose run --rm --build migrate
```

Then start or restart the application with `docker compose up --build -d`.

Open http://localhost:47183. Compose mounts the named `discfolio-config` volume
at `/config` in the container. SQLite uses `/config/discfolio.sqlite`, created
when migrations are applied or the health endpoint is first accessed. The volume persists across
container replacements and `docker compose down`; `docker compose down -v`
deletes it and its data.

For local development, the database defaults to `.data/discfolio.sqlite` in the
project directory. Set `DISCFOLIO_CONFIG_DIR` to use another directory. If
using a bind mount instead of the named volume, ensure it is writable by the
container's `node` user (UID 1000).

SQLite uses MikroORM with the `better-sqlite3` driver. The health endpoint opens
and closes a connection on each check.

## Database schema

The Library and Wishlist store album metadata, album artist credits, and
standard and named editions with owned and desired formats locally. Unlisted
edition metadata remains while another edition of the album is saved. Removing
an album's final normalized selection does not delete catalog metadata or cached
artwork. Migration `009-create-edition-collection-model`
adds the Edition, Copy, and Wishlist selection tables and removes personal
released-Format evidence. Catalog Release Formats remain independent of owned
Copies.
Apply migrations through `011-persist-artwork-independently` to existing
databases before using this version. Migration 011 preserves cached images
while decoupling them from saved Albums so artwork remains available after
collection removal. Existing Library and Wishlist entries are
shown in the editor and move to the normalized tables only when their list is
explicitly saved.

Define entities with MikroORM's `defineEntity` and register them in
[src/db/config.ts](src/db/config.ts). Generate and review schema changes with
`npm run db:migration:create -- --name add-example`, then apply them with
`npm run db:migration:up`. Generated filenames use a zero-padded index and a
hyphenated description, such as `001-create-library.ts`.
Both commands use `DISCFOLIO_CONFIG_DIR` and require the development
dependencies. Migrations are not applied automatically at startup. Back up
existing data before applying migrations. The generated schema snapshot is
local and ignored by Git; ensure it and the database reflect the current
migrations before generating another migration.
Migrations are append-only: never modify or delete an existing migration file.
Add a new migration for schema or data changes, including fixes to earlier
migrations.

To destroy the local database, stop the application and any other database
clients, back up any data you want to keep, and run `npm run db:destroy`.
After displaying the database path, the command requires typing `destroy`;
it deletes the SQLite database and its sidecar files. It uses
`DISCFOLIO_CONFIG_DIR` when set and does not remove a Docker named volume.
Run `npm run db:migration:up` to create a fresh database.

The one-time Edition-first prototype reset is separate from ordinary startup
and refresh. Its backup, destructive scope, migration and restoration
procedures are documented in
[Edition-first collection reset](docs/edition-first-collection-reset.md).

Databases that applied the earlier timestamp-named initial migration are not
automatically upgraded to the renamed migration.
