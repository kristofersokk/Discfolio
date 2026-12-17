# SQLite access, migrations, and data-layer options

Researched: 2026-12-14. Scope: how Discfolio should connect to SQLite and
later structure schema, migrations, and data access. This is research, not a
decision. The adopted approach is described in the
[database guide](../database.md#sqlite-data-access).

Citation keys: **[R-…]** are local repository files, **[N-…]** are the Next.js
16.5.1 docs bundled in `node_modules/next/dist/docs/` (the version installed),
and **[W-…]** are web primary sources listed at the end. Version numbers and
dates from the npm registry reflect the moment of research.

## Summary

- **Keep `node:sqlite`** for now. It matches the repo's runtime pin, needs no
  native dependency in the Docker/standalone build, and the domain model is
  still undecided. Its main cost is stability: Node documents it as "release
  candidate" (Stability 1.2), not stable [W-node-sqlite].
- **Do not add an ORM yet.** Start with plain SQL migrations plus a small
  server-only data-access layer (DAL). Revisit when the schema and queries
  stop being trivial.
- **Most likely upgrade path if an abstraction is wanted:** Kysely (typed query
  builder, `0.x` line, real migrator) or Drizzle (schema-first, but its
  `node:sqlite` driver is only documented for the `1.0.0-rc` line).
  `better-sqlite3` is the safe fallback if `node:sqlite` proves limiting.
- **For DAO-style entities and repositories:** TypeORM and MikroORM both offer
  them. Their documented Node SQLite setup uses `better-sqlite3`, so this
  choice adds an ORM and native driver [W-typeorm-patterns][W-typeorm-sqlite]
  [W-mikro-sql][W-mikro-repositories].
- SQLite itself is a good fit for a single-instance, low-to-moderate traffic
  personal app, and a poor fit if the app becomes write-heavy or multi-server
  [W-sqlite-whentouse].

## What the repository does today

| Fact                                                                                                                   | Source                                                                         |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Node is pinned to `26.x`; the package is ESM.                                                                          | [R-package] `package.json:6-9`                                                 |
| `.nvmrc` is `26`; all Docker stages use `node:26-slim`.                                                                | `.nvmrc:1`, [R-docker] `Dockerfile:1,6,13`                                     |
| Next.js `output: "standalone"`; runtime runs `node server.js`.                                                         | `next.config.ts:4`, `Dockerfile:21,26`                                         |
| DB path is `$DISCFOLIO_CONFIG_DIR/discfolio.sqlite` (`/config` in Docker, `.data` locally), on a named volume.         | `src/app/api/health/route.ts:9-13`, `Dockerfile:19`, `docker-compose.yml:6-10` |
| The only DB use is the health route: `runtime = "nodejs"`, opens `DatabaseSync`, runs `PRAGMA schema_version`, closes. | `src/app/api/health/route.ts:3-17`                                             |
| Tests use `node:sqlite` `DatabaseSync` directly under `node --test`.                                                   | `tests/health.test.ts:5,20-36`, `package.json:18`                              |
| README already says `node:sqlite` is a release candidate and may warn.                                                 | `README.md:82-83`                                                              |
| `*.sqlite` and `*.sqlite-*` are excluded from the Docker context.                                                      | `.dockerignore:10-11`                                                          |
| No dependency on any SQLite driver, ORM, or migration tool; no schema, tables, entities, or migrations exist.          | `package.json:31-35`; `docs/architecture.md:8-11`                              |
| Collection model and price ingestion are explicitly unresolved.                                                        | `docs/architecture.md:18-24`, `docs/roadmap.md:21-24`                          |

Local check on Node 26.15.0: `node:sqlite` exports both `Database` and
`DatabaseSync`, and `process.versions.sqlite` is 3.54.1.

## Findings

### 1. `node:sqlite` (built in)

- **Stability and versions.** Added v22.5.0; "Stability: 1.2 – Release
  candidate"; became a release candidate in v25.7.0; no longer behind a flag
  since v22.13.0/v23.4.0 [W-node-sqlite]. The repo's Node 26 includes it.
- **Node 26 lifecycle.** Node 26 enters LTS on 2026-10-28, maintenance on
  2027-10-20, and reaches end of life on 2029-04-30 [W-node-schedule]. So the
  runtime pin is now an LTS line; only the module's API stability is in question.
- **Rename in 26.11.** `DatabaseSync` → `Database` and `StatementSync` →
  `Statement` in v26.11.0; the old names are kept as documentation-only
  deprecated aliases (DEP0210/DEP0211) [W-node-deprecations]. The repo uses
  `DatabaseSync` (`src/app/api/health/route.ts:3,13`, `tests/health.test.ts:5`),
  which still works but is the old name. Using `Database` requires ≥26.11,
  while `engines` only says `26.x` ([R-package] `package.json:7-9`) and the
  Docker tag `node:26-slim` floats. Pin a minimum if you switch names.
- **Useful features documented for v26:** prepared statements; named
  parameters; `PRAGMA`/`exec` for multi-statement SQL; `timeout` (busy
  timeout, default `0`); foreign keys on by default; `defensive` on by default
  since v25.5.0/v24.14.0; `backup()`; `serialize()`/`deserialize()` (v26.1.0);
  `createTagStore()` for cached tagged-template statements [W-node-sqlite].
- **Gotchas documented:** every API is synchronous and blocks the event loop;
  a JS `number` is always written as `REAL` (use `bigint` for `INTEGER`, or rely
  on column affinity); integers outside the safe range throw unless
  `readBigInts` is enabled [W-node-sqlite]. The v26 page documents
  `isTransaction` but no transaction helper, so transactions are explicit
  `BEGIN`/`COMMIT` (absence in docs, not a verified negative).
- **No third-party native binary.** It ships in Node, so the standalone/Docker
  build has no ABI, prebuild, or file-tracing concerns for the driver itself.
  This is inferred from it being a built-in; I did not run a build.
- **Ecosystem.** Drizzle documents a `node:sqlite` driver, but its install
  steps use `drizzle-orm@rc` [W-drizzle-sqlite]. Kysely lists a community "Node
  SQLite" dialect, not a core one [W-kysely-dialects]; I did not evaluate it.
  The Prisma v7 SQLite page I read documents driver adapters for
  `better-sqlite3`, libSQL, and D1, and I saw no `node:sqlite` adapter there
  [W-prisma-sqlite].

### 2. Third-party drivers

| Driver                   | Current (npm, 2026-12-14)                                     | Notes                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `better-sqlite3`         | 13.2.0, published 2026-11-14; `engines.node >=22` [W-npm]     | Synchronous API; README says it requires a currently supported Node and ships prebuilt binaries for major platforms [W-bs3-readme]. The package exports per-platform entries including `linux-x64`, `linux-arm64`, and `linuxmusl-*`, and has no install script [W-npm]. Bundles SQLite 3.54.1 [W-bs3-compile]. Docs recommend WAL mode and worker threads for slow queries [W-bs3-readme][W-bs3-threads]. |
| `sqlite3` (node-sqlite3) | 6.0.1, published 2026-03-12; `engines.node >=20.17.0` [W-npm] | Async API over a native addon using `prebuild-install` [W-npm]. The `better-sqlite3` README argues it is slower; that comparison is the competitor's own claim [W-bs3-readme].                                                                                                                                                                                                                             |
| `@libsql/client`         | 0.18.0 [W-npm]                                                | libSQL fork; also reaches remote Turso. Drizzle lists extra `ALTER` support and encryption as libSQL advantages [W-drizzle-sqlite]. Only relevant if you want a remote/replicated database.                                                                                                                                                                                                                |

Trade-off versus `node:sqlite`: `better-sqlite3` is a mature, widely
integrated, API-stable choice (Prisma and Drizzle adapters exist), at the cost
of a native dependency to install and trace in the standalone image.

### 3. Next.js and server deployment implications

- The Edge Runtime "does not support Node.js APIs and globals"
  [N-edge-message] (`node_modules/next/dist/docs/messages/node-module-in-edge-runtime.md:9`),
  so any SQLite code must stay in the Node.js runtime. The existing route
  sets `runtime = "nodejs"` and `dynamic = "force-dynamic"`
  (`src/app/api/health/route.ts:5-6`).
- Next.js automatically excludes `better-sqlite3`, `sqlite3`, `@libsql/client`
  and `@prisma/client` from server bundling via its built-in
  `serverExternalPackages` list [N-serverExternalPackages]
  (`…/next-config-js/serverExternalPackages.md:19-95`).
- Standalone output copies "only the necessary files … including select files
  in `node_modules`", but "Next.js might fail to include required files", in
  which case `outputFileTracingIncludes` is the escape hatch
  [N-output] (`…/next-config-js/output.md:35-45,111,196-201`). That is the main
  deployment risk of any native driver. Verify with `npm run build` and a
  Docker run before adopting one.
- Self-hosted caches are per instance and the guide's multi-instance advice
  concerns shared caches and encryption keys [N-self-hosting]
  (`…/guides/self-hosting.md:89-91,161-183`). A SQLite file on a local volume
  implies one writer host: WAL "does not work over a network filesystem" and all
  processes must share a host [W-sqlite-wal]. Do not put the DB on a network
  mount or scale out to multiple containers sharing it.
- Serverless or ephemeral compute is a poor match: local disk may be
  non-persistent [N-self-hosting] (`…/guides/self-hosting.md:115`). The current
  Docker volume setup avoids this.
- `instrumentation.ts`'s `register()` runs once per new server instance and
  must finish before the server handles requests, and should guard Node-only
  code with `process.env.NEXT_RUNTIME === 'nodejs'` [N-instrumentation]
  (`…/guides/instrumentation.md:19,72-90`). It is a candidate place to apply
  migrations at startup, as an alternative to a separate script; the repo's
  `scripts/run-server.mjs` is the other candidate.

### 4. SQLite suitability

- Good: "low to medium traffic websites", fewer than ~100K hits/day as a
  conservative guide; server-side single-application data store
  [W-sqlite-whentouse].
- Poor: many clients on a network filesystem, write-intensive or multi-server
  sites, and high write concurrency ("only one writer at any instant")
  [W-sqlite-whentouse].
- WAL lets readers and a writer proceed concurrently, with the same-host
  restriction above [W-sqlite-wal]. `node:sqlite` defaults the busy timeout to
  0 ms, so set `timeout` if more than one connection writes [W-node-sqlite].
- For a personal/prototype collection tracker on one container this fits
  well. Price lookups from external sources are an I/O concern, not a SQLite
  one; keep writes short.

### 5. Schema and migration approaches

SQLite specifics that affect any approach:

- `PRAGMA user_version` is an integer in the file header that SQLite
  "makes no use of", reserved for applications, which makes it a
  zero-dependency migration version marker [W-sqlite-pragma].
- The health route's `PRAGMA schema_version` is a different counter that
  SQLite increments automatically on any schema change, and the docs warn
  against writing it [W-sqlite-pragma]. It proves the file is a readable DB
  (the corrupt-file test relies on that, `tests/health.test.ts:48-62`), but it
  is not an application migration version. `docs/architecture.md:10` calls it
  "its schema version", which is easy to misread once real migrations exist.
- `ALTER TABLE` natively supports rename table/column and add/drop column;
  other changes need the documented create-new-table, copy, drop, rename
  sequence with foreign keys temporarily off [W-sqlite-alter]. Tools that
  "generate" migrations must emit that sequence.
- `STRICT` tables enforce column types, which offsets SQLite's loose typing
  and the `number`→`REAL` behavior noted above [W-sqlite-strict][W-node-sqlite].

| Approach                                             | What it is                                                                                                                               | Fit                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Hand-written SQL files + tiny runner**          | Ordered `NNNN-name.sql` files, applied in a transaction, version recorded in `user_version` (or a table).                                | Zero dependencies; works with `node:sqlite`; full control of SQLite-specific DDL. You maintain the runner and any rollback story. **Best fit now.**                                                                                                                                                                                    |
| **B. Kysely `Migrator`**                             | TS `up`/`down` files; ordered by name; tracked in a `kysely_migration` table; migrations must be "frozen in time" [W-kysely-migrations]. | Good once you want typed queries. Core SQLite dialect expects a `better-sqlite3`-style driver; I did not verify core support for `node:sqlite` [W-kysely-dialects]. Kysely is pre-1.0 (`latest` 0.29.9, `next` 0.30.0-beta.3) [W-npm].                                                                                                 |
| **C. Drizzle (`drizzle-kit generate/migrate/push`)** | TS schema as source of truth; generates SQL migrations, or `push`es directly; also `pull` from an existing DB [W-drizzle-migrations].    | Strong DX. The docs call `push` "the best approach for rapid prototyping" [W-drizzle-migrations]. But `latest` on npm is 0.45.4 while the docs and `node:sqlite` driver target `1.0.0-rc.6` (published 2026-11-20) [W-npm][W-drizzle-sqlite]. Adopting it now means adopting a release candidate on top of a release-candidate driver. |
| **D. Prisma**                                        | Separate `schema.prisma`, `prisma.config.ts`, generated client, `prisma migrate dev` [W-prisma-sqlite].                                  | Heaviest toolchain (code generation, adapter). Documents `better-sqlite3`, not `node:sqlite`. Overkill for a prototype with an undecided model.                                                                                                                                                                                        |
| **E. MikroORM**                                      | Entity schemas, schema generator and versioned migrations [W-mikro-entity][W-mikro-sql][W-mikro-migrations].                             | Provides an object-oriented model and repositories; the documented SQLite driver uses `better-sqlite3` [W-mikro-sql]. More machinery than plain SQL.                                                                                                                                                                                   |

### 6. DAO / entity / object approaches

Next.js's own guidance for new projects is a **Data Access Layer**: an
internal, server-only library that controls how data is fetched and what is
passed to the render context; modules import `'server-only'`; Server Actions
stay thin and delegate to it; return only what the UI needs, not raw database
records [N-data-security] (`…/guides/data-security.md:56-62,243-253,397-399,441`).
That maps directly to this repo.

| Style                                                  | Description                                                                                                                  | Trade-off                                                                                                                                                     |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Plain functions / repository modules** (recommended) | `src/…/data/releases.ts` exporting functions that run prepared SQL and map rows to plain TS types or DTOs.                   | Minimal and testable; types are hand-maintained and can drift from SQL.                                                                                       |
| **Query builder** (Kysely)                             | Type-safe SQL with DB interface generated or hand-written.                                                                   | Types track schema; adds a dependency; still SQL-shaped.                                                                                                      |
| **Schema-first ORM** (Drizzle/Prisma)                  | Schema declarations produce row types and relations.                                                                         | Offers schema tooling and typed queries, but not the same object-centric entity/repository API as the options below.                                          |
| **TypeORM**                                            | Entities with either active-record methods such as `save()`, or separate repository objects [W-typeorm-patterns].            | Direct match for self-saving objects or DAOs; its documented Node SQLite option uses `better-sqlite3` [W-typeorm-sqlite].                                     |
| **MikroORM**                                           | Entity schemas, optional custom classes, and entity repositories with custom methods [W-mikro-entity][W-mikro-repositories]. | Direct match for entity and repository objects; adds ORM and migration tooling plus the documented `better-sqlite3` driver [W-mikro-sql][W-mikro-migrations]. |

Entity classes can stay server-side; map them to plain DTOs when sending data
to Client Components rather than exposing database records
[N-data-security] (`…/data-security.md:241,441`). Classes are not prohibited
in the server-side data layer.

## Recommendation

1. **Driver:** stay on `node:sqlite`. Switch the code to `Database`/`Statement`
   when convenient and raise the minimum to `>=26.11` (in `engines` and an
   explicit image tag), or keep `DatabaseSync` knowingly on the deprecated
   alias. Re-check the stability index at each Node minor/LTS bump.
2. **Connection settings** to decide when real tables exist: `PRAGMA
   journal_mode = WAL`, a non-zero `timeout`, foreign keys left on (default),
   `STRICT` tables. Use one long-lived connection per server process rather than
   opening per request. The dev-server module-reload behavior of such a
   singleton is untested here (inference).
3. **Migrations:** approach A: numbered `.sql` files and a runner that tracks
   `PRAGMA user_version` and applies changes transactionally where possible,
   with explicit handling for migrations requiring different foreign-key
   settings. Apply them using `instrumentation.ts` `register()` or a startup
   script. If readiness should depend on migration status, compare the
   recorded version with the expected version; merely reading it is not a
   migration check.
4. **Data access:** a server-only DAL of plain functions returning DTOs; no
   ORM until the collection/release/copy model is agreed in the glossary and
   roadmap. If DAO-style entity objects are a priority, evaluate MikroORM or
   TypeORM instead and verify the Next.js standalone build.
5. **Escalation triggers:** move to Kysely (or `better-sqlite3` + Kysely) when
   hand-typed row mapping becomes a maintenance cost; consider Drizzle when its
   1.0 is stable _and_ the model has settled; move to `better-sqlite3` if
   `node:sqlite` stability or missing features block you; move to Postgres if
   multi-instance, write-heavy, or networked access becomes a requirement.

## Gaps and caveats

- I did not install or build any candidate package, and did not run
  `next build` or Docker, so standalone-tracing behavior of `better-sqlite3`
  under Next 16.5.1 is documented, not verified.
- Kysely core support for `node:sqlite`, Prisma `node:sqlite` support beyond
  the page excerpt, and Knex were not evaluated. TypeORM and MikroORM were
  examined against official documentation, but not tested in this project.
- npm package metadata reflects the registry at research time and can change.
- Whether the Node 26 sqlite docs omit a transaction helper was inferred from
  the page contents, not from source code.

## Sources

Local:

- [R-package] `package.json`; [R-docker] `Dockerfile`, `docker-compose.yml`,
  `.dockerignore`, `next.config.ts`, `.nvmrc`; `src/app/api/health/route.ts`;
  `tests/health.test.ts`; `README.md`; `docs/architecture.md`;
  `docs/roadmap.md`.
- [N-serverExternalPackages] `node_modules/next/dist/docs/app/api-reference/config/next-config-js/serverExternalPackages.md`
- [N-output] `node_modules/next/dist/docs/app/api-reference/config/next-config-js/output.md`
- [N-self-hosting] `node_modules/next/dist/docs/app/guides/self-hosting.md`
- [N-instrumentation] `node_modules/next/dist/docs/app/guides/instrumentation.md`
- [N-data-security] `node_modules/next/dist/docs/app/guides/data-security.md`
- [N-edge-message] `node_modules/next/dist/docs/messages/node-module-in-edge-runtime.md`

Web:

- [W-node-sqlite] Node.js v26 `node:sqlite`: https://nodejs.org/docs/latest-v26.x/api/sqlite.html
- [W-node-deprecations] Node.js v26 DEP0210/DEP0211: https://nodejs.org/docs/latest-v26.x/api/deprecations.html
- [W-node-schedule] Node.js release schedule: https://raw.githubusercontent.com/nodejs/Release/main/schedule.json
- [W-sqlite-whentouse] https://www.sqlite.org/whentouse.html
- [W-sqlite-wal] https://www.sqlite.org/wal.html
- [W-sqlite-pragma] https://www.sqlite.org/pragma.html
- [W-sqlite-alter] https://www.sqlite.org/lang_altertable.html
- [W-sqlite-strict] https://www.sqlite.org/stricttables.html
- [W-bs3-readme] https://github.com/WiseLibs/better-sqlite3 (`README.md`)
- [W-bs3-compile] https://github.com/WiseLibs/better-sqlite3/blob/master/docs/compilation.md
- [W-bs3-threads] https://github.com/WiseLibs/better-sqlite3/blob/master/docs/threads.md
- [W-drizzle-sqlite] https://orm.drizzle.team/docs/sqlite/get-started-sqlite
- [W-drizzle-migrations] https://orm.drizzle.team/docs/migrations
- [W-kysely-dialects] https://kysely.dev/docs/dialects
- [W-kysely-migrations] https://kysely.dev/docs/migrations
- [W-prisma-sqlite] https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/sqlite
- [W-typeorm-patterns] https://typeorm.io/docs/guides/active-record-data-mapper/
- [W-typeorm-sqlite] https://typeorm.io/docs/drivers/sqlite/
- [W-mikro-entity] https://mikro-orm.io/docs/guide/first-entity
- [W-mikro-repositories] https://mikro-orm.io/docs/repositories
- [W-mikro-sql] https://mikro-orm.io/docs/usage-with-sql
- [W-mikro-migrations] https://mikro-orm.io/docs/migrations
- [W-npm] npm registry metadata for `better-sqlite3`, `sqlite3`,
  `@libsql/client`, `drizzle-orm`, `drizzle-kit`, `kysely`:
  https://registry.npmjs.org/<package>
