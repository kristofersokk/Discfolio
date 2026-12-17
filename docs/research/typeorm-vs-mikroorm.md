# TypeORM vs MikroORM for Discfolio's SQLite layer

Checked: 2026-12-14. Research only: nothing was installed, built, or run
against either ORM, and no project code was sent anywhere. This extends
[sqlite-options.md](sqlite-options.md) with a focused comparison for the
requested DAO layer. It does not make a decision; the adopted approach is
described in the [database guide](../database.md#sqlite-data-access).

Labels: **Fact** = stated by an official doc, package file, or tracker item
linked here. **Local** = observed in this repo. **Inference** = my reasoning.
**Unverified** = not tested in this project.

## Bottom line

- **Recommend MikroORM 7 using `defineEntity` (no decorators) on
  `@mikro-orm/sqlite` (better-sqlite3)** for the requested DAO layer. The main
  reasons are decorator-free entity definitions, repositories and migration
  tooling; project-specific compatibility still needs a spike (see below).
- **TypeORM is also viable.** Its common decorator-based setup requires legacy
  decorator settings this repo does not use, and I found no `node:sqlite`
  driver in it. Its decorator-free `EntitySchema` path exists, but its documented
  migration CLI flow assumes `ts-node` or compiled JS.
- The domain model is still undecided (Local: `docs/architecture.md`,
  `docs/roadmap.md`); choosing a DAO library does not determine the tables or
  relationships.
- Both ORMs' documented SQLite path adds `better-sqlite3`, a native dependency.
  Only MikroORM ships a `node:sqlite` bridge, and its own docs do not describe it.

## Local facts that drive the comparison

| Local fact                                                                                                                                                                            | Why it matters                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`: `"type": "module"`, `engines.node` `26.x`, TypeScript `^7.0.2` (7.0.2 installed), Next `^16.5.1` (16.5.1 installed), no DB dependency.                                | Both ORMs' engine ranges include Node 26 (see "Versions"). ESM matters for the MikroORM and CLI notes.                                            |
| `tsconfig.json`: `erasableSyntaxOnly`, `noEmit`, `isolatedModules`, `target: es2024`, `strict`, `exactOptionalPropertyTypes`. No `experimentalDecorators` or `emitDecoratorMetadata`. | Legacy decorators and decorator metadata are off. `erasableSyntaxOnly` is aimed at Node's TypeScript type stripping.                              |
| `npm test` runs `node --test tests/health.test.ts tests/standalone.test.ts`, so tests run TypeScript directly under Node.                                                             | Direct Node execution is a separate compile path from Next.js.                                                                                    |
| Test evidence supplied for this task: on Node v26.15.0, `@entity class Example {}` fails with `SyntaxError`.                                                                          | **Local fact:** decorated entity files cannot be imported by `node --test` here. Any test that imports them needs another loader or compile step. |
| `next.config.ts`: `output: "standalone"`; Docker runs `node server.js` on `node:26-slim`, DB at `$DISCFOLIO_CONFIG_DIR` (`/config` volume).                                           | Native driver tracing and migration timing matter (see "Next.js and operations").                                                                 |
| `src/app/api/health/route.ts` uses `node:sqlite` `DatabaseSync` with `runtime = "nodejs"`.                                                                                            | The current SQLite access path is the built-in driver.                                                                                            |

Distinction to keep: Node-run tests and scripts, and the Next.js build, are
separate compilers. I verified that Node rejects decorator syntax. I did **not**
verify that `next build` compiles decorated entities in this repo
(**Unverified**).

## Versions (npm registry, 2026-12-14)

| Package                                                                    | Latest              | Engines                                 | Notes                                                                                                                                                                                    |
| -------------------------------------------------------------------------- | ------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `typeorm`                                                                  | 1.1.4 (2026-12-03)  | `^20.19.0 \|\| ^22.13.0 \|\| >=24.11.0` | Dependencies include `reflect-metadata`. `better-sqlite3` (`^12 \|\| ^13`) is an optional peer. `exports` has `import` and `require`.                                                    |
| `@mikro-orm/core`, `/sqlite`, `/sql`, `/migrations`, `/cli`, `/decorators` | 7.2.14 (2026-12-12) | `>= 22.17.0`                            | `@mikro-orm/sqlite` depends directly on `better-sqlite3` 13.2.0, `kysely` and `@mikro-orm/sql`. It is `"type": "module"`. `@mikro-orm/better-sqlite` is the v6 name (latest tag 6.6.14). |
| `better-sqlite3`                                                           | 13.2.0 (2026-11-14) | `>=22`                                  | Per-platform prebuild entries in `exports`, `gypfile: false`.                                                                                                                            |

Sources: https://registry.npmjs.org/typeorm,
https://registry.npmjs.org/@mikro-orm/sqlite,
https://cdn.jsdelivr.net/npm/typeorm@1.1.4/package.json,
https://cdn.jsdelivr.net/npm/@mikro-orm/sqlite@7.2.14/package.json,
https://cdn.jsdelivr.net/npm/better-sqlite3@13.2.0/package.json.

## Entity definitions: decorators versus alternatives

|                                       | TypeORM 1.1                                                                                                                      | MikroORM 7.2                                                                                                                                                                                                     |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary documented style              | `@Entity`, `@Column`, `@PrimaryGeneratedColumn` classes [T-entities].                                                            | Docs offer `defineEntity` (recommended, "without decorators") or decorated classes [M-defining][M-define-entity].                                                                                                |
| Decorator settings                    | Getting-started says to enable `experimentalDecorators` and `emitDecoratorMetadata`, and to import `reflect-metadata` [T-start]. | Two decorator families. Legacy needs `experimentalDecorators` (plus `emitDecoratorMetadata` only with reflect-metadata). ES-spec decorators need no TS config but cannot use metadata reflection [M-decorators]. |
| Decorator-free option                 | `EntitySchema` with `columns` and `relations` objects, optionally typed with an interface [T-schema].                            | `defineEntity` with `p.*` builders and `defineEntity` + class (`setClass`) for methods and inferred types [M-define-entity].                                                                                     |
| Type safety of the non-decorator path | `EntitySchema<Interface>` is checked against a hand-written interface [T-schema].                                                | `InferEntity<typeof Schema>` or `Schema.class` derive the type from the definition [M-define-entity].                                                                                                            |
| Standard (TC39) decorators            | Docs give no ES-decorator setup. A 2018 issue about TC39 decorators is still open [T-issue-2968].                                | Supported via `@mikro-orm/decorators/es` [M-decorators].                                                                                                                                                         |

Assessment for this repo:

- **Fact:** `erasableSyntaxOnly` does not itself ban decorators, but Node 26.15.0
  rejects them (local evidence above). Decorated entities would have to go through
  Next's compiler, or another transform for tests and scripts.
- **Fact:** Next.js bundles a compiler flag for legacy decorators. It reads
  `experimentalDecorators` from `tsconfig.json`, and the bundled docs say it is
  "only supported for compatibility" and not recommended for new apps
  (`node_modules/next/dist/docs/architecture/nextjs-compiler.md:174-186`, Next
  16.5.1). Next's compiler also reads `emitDecoratorMetadata` from tsconfig
  [N-pr-100981].
- **Fact:** TypeScript 7's native port implements `experimentalDecorators`,
  `emitDecoratorMetadata` and ES decorator transforms (merged PRs
  typescript-go #2343 and #2926 [TS-pr-2343][TS-pr-2926]). The repo uses `noEmit`,
  so typechecking only needs the flags. **Unverified:** the decorator semantics
  under `target: es2024` (`useDefineForClassFields` interaction) with either ORM.
- **Inference:** decorator-free definitions avoid the Node-versus-Next split. A
  `defineEntity` file is ordinary erasable TypeScript, so it could in principle be
  imported by `node --test`. **Unverified:** I did not run this.

TypeORM's `EntitySchema` has no documented way to share base columns except
spreading column objects [T-schema]. MikroORM `defineEntity` supports spreading,
`extends`, and base classes [M-define-entity].

## Repositories and custom DAO methods

- **TypeORM:** repositories via `dataSource.getRepository(User)`;
  custom methods via `.extend({ ... })`; inside transactions you must use the
  manager's `withRepository` [T-custom-repo]. Active Record (`BaseEntity`) is also
  offered [T-start]. Doc caveat: constructor arguments of entities must be
  optional [T-entities].
- **MikroORM:** `EntityRepository` subclasses registered through the entity
  definition (`repository: () => AuthorRepository`). Typing the result of
  `em.getRepository()` takes the `repository` option or `EntityRepositoryType`
  [M-repositories]. Note the unit-of-work model: `em.flush()` persists tracked
  changes in a transaction by default [M-sql]. SQL-specific methods need the
  driver package's `EntityRepository` import [M-repositories].
- **Inference:** TypeORM's `save()`-per-call model is closer to plain DAO calls.
  MikroORM's identity map and unit of work add a request-scoped `EntityManager`
  concept (fork per request) that a Next.js route handler would need to respect.
  I did not find MikroORM's Next.js-specific guidance in the docs I read.

Both would sit behind this repo's server-only DAL, returning plain DTOs rather
than entities to Client Components. That pattern comes from the bundled Next.js
guide (`node_modules/next/dist/docs/app/guides/data-security.md`), cited in
sqlite-options.md.

## Relationships and type safety

- Both support many-to-one, one-to-many, one-to-one and many-to-many
  [T-start][M-sql]. MikroORM manages pivot tables for many-to-many automatically
  [M-sql].
- MikroORM's relation types distinguish loaded and unloaded state (`Ref`,
  `Loaded`, `$`) so unloaded access is a compile error [M-relations]. TypeORM
  relation properties are typed as the target type regardless of load state
  (**Inference** from its entity examples [T-entities]; I did not find an
  equivalent loaded-state type).
- With MikroORM's `ReflectMetadataProvider`, nullable columns and relation
  targets must be declared explicitly. `TsMorphMetadataProvider` infers them but
  needs `declaration: true`, `ts-morph`, and `.d.ts` output [M-decorators].
  `defineEntity` states types directly, so neither provider is needed.
- Entities of both ORMs are classes with mutable fields. With
  `exactOptionalPropertyTypes` on, `?` fields and nullable columns need care
  (**Unverified**).

## Migrations and production operation

|                           | TypeORM                                                                                                                                              | MikroORM                                                                                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generate from entity diff | `typeorm migration:generate -d <datasource>` writes `up`/`down` SQL; exits `1` if no changes [T-gen].                                                | `mikro-orm migration:create` writes a class with `up()` and `down()`, plus a schema snapshot used for later diffs [M-migrations].                  |
| Run                       | `typeorm migration:run -d <datasource>`. Docs say run/revert only work on `.js`, so compile first or use `ts-node` (`typeorm-ts-node-esm`) [T-exec]. | `migration:up`; CLI uses `tsx` for TS files automatically if installed [M-migrations]. Or `orm.migrator.up()` from your own script [M-migrations]. |
| Production files          | Compiled JS migrations.                                                                                                                              | `migrations.path` (JS) with `pathTs` (TS) [M-migrations]. `migrationsList` for bundled apps [M-migrations].                                        |
| Transactions              | Not covered in the pages I read.                                                                                                                     | Each migration in a transaction by default, all wrapped in one master transaction (`allOrNothing`) [M-migrations].                                 |
| Safety knobs              | `synchronize: true` is described as unsafe for production [T-why].                                                                                   | `safe`, `dropTables: false`, `migration:check`, `migration:pending` [M-migrations]. Schema generator also covers prototyping [M-sql].              |
| Tracking table            | Not covered in the pages I read.                                                                                                                     | `mikro_orm_migrations` by default [M-migrations].                                                                                                  |

Notes:

- **Inference:** the TypeORM CLI is a poor match for `"type": "module"` plus
  TypeScript 7 plus Node type stripping, because its documented TS path is
  `ts-node` (an optional peer, `^10.9.2`) [npm-typeorm]. I did not test it. The
  compiled-JS route needs a separate build for migrations only.
- **Inference:** MikroORM's programmatic `orm.migrator.up()` could be called from
  the existing `scripts/run-server.mjs` or `instrumentation.ts` (see
  sqlite-options.md section 3). Migration files are classes extending
  `Migration` with `this.addSql(...)`, which is erasable TypeScript, but whether
  Node can import them directly is **Unverified**.
- SQLite's `ALTER TABLE` is limited (sqlite.org/lang_altertable.html). I did not
  verify how either generator handles unsupported alterations (table rebuilds,
  foreign-key toggling). Review every generated SQLite migration by hand. The
  MikroORM option `disableForeignKeys` and the transactional defaults are
  documented, but their SQLite behavior is **Unverified**.
- MikroORM warns that using the `EntityManager` inside migrations is discouraged
  because it depends on current entity metadata [M-migrations]. Prefer raw SQL for
  data migrations in either ORM.

## SQLite drivers: `node:sqlite` versus `better-sqlite3`

| Question                      | TypeORM 1.1.4                                                                                                                                                                                                | MikroORM 7.2.14                                                                                                                                                                                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documented Node SQLite driver | `better-sqlite3` and `sql.js` [T-sqlite].                                                                                                                                                                    | `@mikro-orm/sqlite`, which wraps `better-sqlite3`; also `libsql` and `sql-js` [M-sql].                                                                                                                                                                                                                                      |
| `node:sqlite` support         | **None found.** Published driver folders are only `better-sqlite3` and `sqlite-abstract` (file listing of the 1.1.4 package), and the request issue #11164 is open, last updated 2026-12-07 [T-issue-11164]. | **Present in package source, not in docs I read.** `@mikro-orm/sql@7.2.14` exports `NodeSqliteDialect`, a Kysely dialect that wraps `node:sqlite` `DatabaseSync` [M-nodedialect]. It was added by merged PR #7204 [M-pr-7204]. `BaseSqliteConnection` throws unless a dialect is supplied via `driverOptions` [M-baseconn]. |
| Docs mention it               | No.                                                                                                                                                                                                          | I found no `node:sqlite` mention on the docs pages I checked (migrations, deployment, repositories, schema generator, transpilers, first-entity, usage-with-sql).                                                                                                                                                           |
| Driver options                | `enableWAL`, `timeout` (default 5000), `prepareDatabase`, `statementCacheSize` [T-sqlite].                                                                                                                   | Native client via `getNativeClient()`. The README example uses `driverOptions: new NodeSqliteDialect(':memory:')` [M-pr-7204].                                                                                                                                                                                              |

Practical reading:

- Staying on `node:sqlite` is only realistic with MikroORM, and only through an
  undocumented-in-docs, source-level bridge. **Unverified here:** whether the
  schema generator, migrator, dump execution and transactions work through it,
  and how it treats file paths, WAL and the busy timeout. The class passes only a
  `dbName` string to `DatabaseSync` (`NodeSqliteDialect.js`).
- The documented `@mikro-orm/sqlite` package depends on `better-sqlite3`, even
  when investigating a custom dialect; the bridge does not by itself establish
  a native-dependency-free configuration [M-sql] (package metadata above).
- The `node:sqlite` module is Node "release candidate" (Stability 1.2) per
  sqlite-options.md [N-sqlite]. Relying on it through a third-party adapter
  adds a second moving part.
- With `better-sqlite3`, Next.js already lists it in `serverExternalPackages`
  (local `serverExternalPackages.md:48`). Whether it traces correctly into
  `.next/standalone` on `node:26-slim` is **Unverified**; the package has
  per-platform prebuilds and no install script (package.json above), but I did
  not build the image.

## Next.js and operations

- **Fact (local, Next 16.5.1 docs):** the default external list includes
  `@mikro-orm/core`, `@mikro-orm/knex` and `better-sqlite3`; `typeorm` is not
  on it (`serverExternalPackages.md:30-31,48`). `@mikro-orm/knex` is the v6-era
  package. v7 uses `@mikro-orm/sql` and `@mikro-orm/sqlite`, which the list does
  not name. **Inference:** either ORM may need explicit `serverExternalPackages`
  entries; untested.
- **Fact (tracker):** with Next 16 Turbopack production builds, server-side
  class names are minified. A MikroORM 7 user reported duplicate-table and
  duplicate-decorator discovery errors from decorated entities with mangled
  names (mikro-orm #8107, Next.js 16.3.0). Both issues are closed: #8208 says the
  discovery fix landed but name-keyed lookups remain, e.g. entity subscribers
  [M-issue-8107][M-issue-8208]. The Next.js side issue (#96574) is closed and
  locked as resolved; a maintainer said relying on class names is a library
  bug [N-issue-96574]. I did not determine what fix shipped or whether it is in
  16.5.1.
- **Inference:** TypeORM derives default table names from class names (its
  `@Entity()` example creates a table named after the class [T-entities]), so a
  minifier could affect it the same way unless names are explicit. Set explicit
  table names with either ORM. **Unverified** for TypeORM.
- **Fact:** MikroORM documents deployment caveats for `ts-morph` discovery and a
  metadata cache you can pre-generate (`cache:generate`) [M-deploy]. With
  `defineEntity` or `ReflectMetadataProvider` you avoid `ts-morph` altogether
  (inference from [M-decorators]).
- **Fact:** MikroORM's `defineEntity` + class pattern requires `setClass()` to
  run at module load before `MikroORM.init()` [M-define-entity].
- Connection lifecycle: initialise one ORM or `DataSource` per server process
  and guard against dev-mode reload duplication. I found no first-party Next.js
  guide for either ORM, so this is **Unverified** project risk.
- Single-writer SQLite constraints from sqlite-options.md apply unchanged: one
  container, local volume, set a busy timeout. TypeORM's default for
  better-sqlite3 is 5000 ms and `enableWAL` is off by default [T-sqlite].

## Testing

- **TypeORM:** in-memory better-sqlite3 (`database: ":memory:"`) is the usual
  route (**Inference**; the driver option is documented [T-sqlite]). Decorated
  entities will not load under the repo's current `node --test` setup (local
  evidence), so tests would need a transform or `EntitySchema`.
- **MikroORM:** `:memory:` is shown with `NodeSqliteDialect` in the PR example
  [M-pr-7204]; `sql.js` is an in-memory WASM option [M-sql]. A request-scoped
  `em.fork()` isolates identity maps in tests (**Inference** from the
  documented identity-map model [M-relations]).
- For both, keeping a thin DAL interface lets most tests avoid the ORM entirely.

## Complexity and downsides

|                   | TypeORM                                                                                                                                                                                       | MikroORM                                                                                                                                                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup weight      | `typeorm` + `reflect-metadata` + `better-sqlite3`; legacy decorator flags if using decorators; CLI TS strategy.                                                                               | `@mikro-orm/core` + `/sqlite` + `/migrations` + `/cli` (+ `tsx` for the CLI); config file; `EntityManager` discipline.                                                                                                                  |
| Concepts to learn | DataSource, repositories, QueryBuilder, subscribers.                                                                                                                                          | Unit of work, identity map, `EntityManager` forks, `Ref`/`Loaded`, discovery.                                                                                                                                                           |
| Notable downsides | Decorator metadata path is the documented norm, which conflicts with Node type stripping and the repo's compiler flags. No `node:sqlite`. Large multi-database surface for a SQLite-only app. | Larger conceptual model than a DAO app needs. `node:sqlite` bridge is undocumented in the docs I read. Class-name mangling reports under Turbopack (decorated entities). Several packages must stay at the same version (all `7.2.14`). |
| Maturity signals  | `1.1.4` on 2026-12-03; 1.0 milestone closed 2026-07-15 [T-issue-11024]. Recent release notes show CI on Node 26 and a TS 6 build [T-release].                                                 | Frequent 7.2.x releases; `engines >= 22.17`.                                                                                                                                                                                            |

## Recommendation for this prototype

1. **Prefer MikroORM with `defineEntity`**
   over decorators, `@mikro-orm/sqlite` (better-sqlite3), explicit table names,
   and programmatic or CLI migrations reviewed by hand. This keeps
   `experimentalDecorators` off and keeps entity files erasable.
2. **Consider TypeORM if** its Active Record or `save()` style is preferable.
   The documented decorator approach needs `experimentalDecorators` and
   `emitDecoratorMetadata`; consider `EntitySchema` to avoid decorators. The
   documented migration CLI needs compiled JS or `ts-node`, and the documented
   SQLite setup uses `better-sqlite3`.
3. **Treat `node:sqlite` through MikroORM as an experiment**, not a plan, until a
   spike shows the migrator and schema tooling work through `NodeSqliteDialect`.

## Spike checklist (not performed)

Do these in a throwaway branch before any adoption:

1. `next build` plus a Docker run with `output: "standalone"` and the chosen
   driver, to confirm tracing and that the health route still works.
2. A `defineEntity` entity imported by `node --test` under Node 26 (test whether
   Node can import it without a loader).
3. Generate, inspect and apply an initial and a column-change migration on
   SQLite; confirm the SQL for table rebuilds and foreign keys.
4. For MikroORM, try `NodeSqliteDialect` with the migrator and the schema
   generator. Record any failure.
5. Production build with minification on and two entities, to rule out the
   class-name issues above, with and without explicit table names.
6. Check `serverExternalPackages` need for `@mikro-orm/*` or `typeorm`.

## Gaps and caveats

- No dependency was installed and no ORM code was executed; every
  compatibility statement outside the local `node` decorator failure is
  documentation, package source or tracker evidence.
- Tracker items (issues, PRs) are user or maintainer statements at one point in
  time. I did not follow their linked fixes to a released version.
- I did not read the TypeORM or MikroORM pages on transactions, subscribers,
  query builders or SQLite schema-diff internals.
- Docs sites render the latest versions; TypeORM's docs show no version banner,
  MikroORM's show "Version: 7.2".

## Sources

TypeORM

- [T-start] https://typeorm.io/docs/getting-started/
- [T-entities] https://typeorm.io/docs/entity/entities/
- [T-schema] https://typeorm.io/docs/entity/separating-entity-definition/
- [T-custom-repo] https://typeorm.io/docs/working-with-entity-manager/custom-repository/
- [T-sqlite] https://typeorm.io/docs/drivers/sqlite/
- [T-why] https://typeorm.io/docs/migrations/why/
- [T-gen] https://typeorm.io/docs/migrations/generating/
- [T-exec] https://typeorm.io/docs/migrations/executing/
- [T-issue-11164] https://github.com/typeorm/typeorm/issues/11164 (node:sqlite request, open)
- [T-issue-2968] https://github.com/typeorm/typeorm/issues/2968 (TC39 decorators, open)
- [T-issue-11024] https://github.com/typeorm/typeorm/issues/11024 (carries the closed 1.0 milestone)
- [T-release] https://github.com/typeorm/typeorm/releases/tag/1.1.4
- [npm-typeorm] https://cdn.jsdelivr.net/npm/typeorm@1.1.4/package.json

MikroORM

- [M-defining] https://mikro-orm.io/docs/defining-entities
- [M-define-entity] https://mikro-orm.io/docs/define-entity
- [M-decorators] https://mikro-orm.io/docs/using-decorators
- [M-repositories] https://mikro-orm.io/docs/repositories
- [M-relations] https://mikro-orm.io/docs/type-safe-relations
- [M-sql] https://mikro-orm.io/docs/usage-with-sql
- [M-migrations] https://mikro-orm.io/docs/migrations
- [M-deploy] https://mikro-orm.io/docs/deployment
- [M-nodedialect] https://cdn.jsdelivr.net/npm/@mikro-orm/sql@7.2.14/dialects/sqlite/NodeSqliteDialect.js
- [M-baseconn] https://cdn.jsdelivr.net/npm/@mikro-orm/sql@7.2.14/dialects/sqlite/BaseSqliteConnection.js
- [M-pr-7204] https://github.com/mikro-orm/mikro-orm/pull/7204
- [M-issue-8107] https://github.com/mikro-orm/mikro-orm/issues/8107
- [M-issue-8208] https://github.com/mikro-orm/mikro-orm/issues/8208

Next.js, TypeScript, Node

- [N-issue-96574] https://github.com/vercel/next.js/issues/96574
- [N-pr-100981] https://github.com/vercel/next.js/pull/100981
- [TS-pr-2343] https://github.com/microsoft/typescript-go/pull/2343
- [TS-pr-2926] https://github.com/microsoft/typescript-go/pull/2926
- [N-sqlite] https://nodejs.org/docs/latest-v26.x/api/sqlite.html
- Local Next.js 16.5.1 docs: `node_modules/next/dist/docs/architecture/nextjs-compiler.md`,
  `node_modules/next/dist/docs/app/api-reference/config/next-config-js/serverExternalPackages.md`

Local files read: `package.json`, `tsconfig.json`, `Dockerfile`,
`docker-compose.yml`, `next.config.ts`, `scripts/*.mjs`,
`src/app/api/health/route.ts`, `docs/architecture.md`, `docs/roadmap.md`,
`docs/research/sqlite-options.md`.
