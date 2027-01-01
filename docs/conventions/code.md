# Conventions: code

Read before writing or changing code. The hard rules for every session are in
[Always](always.md); the other parts are listed in the
[conventions index](../conventions.md). Rules for the Node.js version and for
adding dependencies are in [Dependencies](implementer.md#dependencies).

## TypeScript and Next.js

- Keep the strict TypeScript settings enabled. Avoid `any` and unchecked type
  assertions; use types, narrowing, and runtime validation at untrusted
  boundaries instead.
- Import internal modules through the TypeScript path aliases: `@/*` for
  `src/*`, and `@migrations/*` for `migrations/*`. Leave off the `.ts` or
  `.tsx` extension. Parent-relative imports such as `../` are a lint error
  everywhere except `scripts/`, which Node.js runs directly and which cannot
  resolve the alias. Same-directory `./` imports stay allowed. The rule
  covers static imports, re-exports and dynamic `import()` with a string
  literal; it does not see paths built at runtime, such as `new URL()` or
  `join()` arguments.
- Parse all user-input data with a Zod schema before using it. Validate again
  at the server boundary even when client-side validation is present, and
  report invalid input clearly.
- Use the domain terms in the [glossary](../glossary.md) for concepts in code.
  Keep functions and modules focused, and favor clear names over comments that
  restate the code.
- Prefer server components; introduce client components when interactivity or
  browser APIs require them. Pass plain data rather than ORM entities across the
  server/client boundary.
- Check the installed Next.js documentation when using its APIs and
  conventions; this project may use a newer version than familiar examples.

## Node.js modules and scripts

- Use ES modules and `node:` imports for Node.js built-ins. Keep Node-only
  modules and database access on the server, not in client components.
- Scripts that start child processes pass `windowsHide: true`, so that no
  console windows open on Windows, especially for detached background
  processes such as the demo started by `npm run shot`. `npm run windowshide:check`
  (part of `npm run check`) fails on a call in `scripts/` or `tests/` without it.
- A hook or script that reads command text must handle both agent shells, Git
  Bash and PowerShell; see [Agent shells](../development.md#agent-shells).

## Linting and formatting

- Format with Oxfmt only, as [Always](always.md) requires.
- Run `npm run lint`, `npm run format:check`, and `npm run typecheck` before
  considering a change complete. Use `npm run lint:fix` and `npm run format`
  to apply supported fixes.
- Follow the checked-in Oxlint and Oxfmt configuration rather than maintaining
  a separate set of manual formatting rules. Avoid disabling rules unless
  necessary; explain a narrow exception where it is used.
- A lint disable comment names the rules it disables. `npm run disables:check`,
  one of the fast checks, fails on one that names none, which would switch off
  every rule, the project's own included.

## Testing

- Use the existing Node.js test runner and `node:assert/strict`. Add focused
  tests for new behavior and bug fixes, including relevant failure and edge
  cases. Test observable behavior rather than implementation details.
- Keep tests isolated and repeatable: use temporary storage for database tests,
  restore changed environment variables, and close resources and clean up.
  Do not depend on a developer's real collection or network services.
- Name test files for Node's test discovery (for example `*.test.ts`) so
  `npm test` runs them. When to run which checks is in
  [Check levels](implementer.md#check-levels).
- An **app test** is a test file that starts the real app, a demo, a browser or
  a build. Name it `*.app.test.ts`, for example
  `releases-list-browser.app.test.ts`. App tests are slow and need the
  test build, so they run only in `npm test` and the full check. A test that
  only spawns a small script, git or node is not an app test.
  `npm run apptest:check`, one of the fast checks, fails
  when an app test lacks the ending, when a file with the ending starts none of
  these, when a test file does not end in `.test.ts`, and when the name of a
  tracked file outside `tests/` makes `npm test` run it as a test.
- `npm test` builds the app once into `.builds/test` before any test file starts,
  and app tests start a production server on that build with
  `scripts/browser-test-server.mjs`, each with its own port, config directory
  and mock catalog and artwork URLs. These are read at runtime: a setting that
  the build would fix cannot differ between tests. Do not copy the app or
  build it in a test. Run one app test with `npm test -- <file>`, which makes the
  build first, and other test files with `npm run test:files -- <file>`, which
  does not. Test runs [queue by themselves](implementer.md#check-levels).
- Test files run several at a time, so a test shares nothing with another file:
  no fixed port, and no fixed file or folder name that a second file uses.
- A browser test waits for the state it needs, such as a result, a request or a
  closed dialog, never for a fixed time before it acts. It holds a response
  with a promise instead of a delay (`tests/support/held-requests.ts`), and
  measures a debounce on the page's own clock (`tests/support/request-delay.ts`).
  A state that Playwright's own waits cannot express is read again until it is
  right (`tests/support/read-until.ts`). A click that must not scroll the page
  waits for a view transition to end first (`tests/support/transition-done.ts`).
- A browser test reads positions and sizes that it compares with each other in
  one `evaluate` (`tests/support/read-boxes.ts` does it for several locators),
  never with one `boundingBox()` call each: content that loads in between moves
  the page, and the comparison then fails although the layout is right.
- The lint rule `discfolio/no-timed-waits` refuses `waitForTimeout`, a promise
  that only waits on `setTimeout`, and `node:timers/promises` in app tests,
  except as a time limit directly in `Promise.race([...])`. Only a wait that
  proves that nothing more happens may stay, with its reason:
  `// oxlint-disable-next-line discfolio/no-timed-waits -- <reason>`.
- An app test that starts a server waits for it with `waitForServer`
  (`tests/support/wait-for-server.ts`).
- An app test uses `next dev` only to test what exists only in dev mode: demo
  mode and the component gallery. It starts `scripts/demo-mode.mjs` with a build
  name of its own in `DISCFOLIO_NEXT_DIST_DIR`, never `test`. A test that only
  needs demo data seeds it and uses the test build (`withDemoApp` in
  `tests/support/demo-app.ts`).
- Requests to a fake MusicBrainz catalog wait a second between each other, as
  real ones do. A test that calls the catalog in its own process imports
  `tests/support/no-request-spacing.ts` first to skip that wait, unless it
  asserts spacing, retries, timeouts or time budgets.
- A test that compares paths passes each one through `realpathSync.native`
  first. On Windows a shell may spell the drive `c:` or `C:`, so a comparison
  of the paths as plain text passes or fails by how the test was started.
- There is no coverage threshold; prefer meaningful tests over tests written
  solely to increase a percentage.
- Test a UI ticket through browser tests that hold the app's API responses
  under the test's control. Test a logic ticket through the module's
  exported functions.
- Browser tests find elements by role, accessible name or a `data-slot`
  hook, never by SVG shapes, attributes like `fill`, or markup order inside a
  component. A component that tests need to inspect exposes `data-slot` and
  state attributes such as `data-filled`.

## Database

- Follow the [SQLite data access guidance](../database.md#sqlite-data-access):
  use decorator-free `defineEntity` schemas, register entities in
  `src/db/config.ts`, and use repositories on the Node.js server.
- Write only through `queueWrite`, and never wait for the network inside it; see
  [The write queue](../database.md#the-write-queue).
- Generate and review migrations for schema changes, commit them with the
  related code. From the first tagged release on, test supported upgrades
  against representative existing data.
  `npm run dev`, `npm start` and Docker apply pending migrations on startup,
  after backing up an existing database. See the [database guide](../database.md)
  for commands.
- Until the first tagged release, change the baseline migration
  (`001-create-schema`) in place for schema changes and recreate local
  databases; see [the database guide](../database.md#creating-and-applying-migrations).
  After that release, keep migrations append-only: never modify or delete an
  existing migration file. Add a new migration for every schema or data
  change, including fixes to earlier migrations. Document breaking changes and
  their impact on existing databases.
- Name migrations with a three-digit, zero-padded index and a lowercase,
  hyphen-separated description, such as `001-create-schema.ts`.
- Model constraints and indexes around actual domain rules and query needs.
  Use transactions for changes that must succeed or fail together, and avoid
  destructive schema changes without a data-preservation plan.
- Enable and verify SQLite foreign-key enforcement on every connection that
  relies on it; test the constraints and deletion behavior. Parameterize query
  values instead of building SQL from user input.
- Back up existing data before migrations or destructive operations, and
  periodically verify that backups can be restored. For a live database, use
  a SQLite-aware backup method such as the
  [Online Backup API](https://www.sqlite.org/backup.html), rather than copying
  only the database file while writes may be happening.
- Keep database tests isolated from the configured application database. Do not
  commit database files, secrets, or real collection data.

## MusicBrainz

These conventions apply when the planned integration is implemented.

- Follow the current
  [MusicBrainz rate-limiting rules](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting).
  Identify Discfolio with a meaningful `User-Agent` containing its version and
  a maintainer contact URL or email.
- Limit all MusicBrainz requests together to no more than one per second,
  independently of search debouncing. Account for other traffic sharing the
  same IP; respect throttling, including HTTP 503, with bounded retries and
  backoff rather than retrying immediately.
- Send every request with `requestValidated` from
  `src/catalog/musicbrainz-request.ts`, which keeps the one queue of the
  process. The queue is on `globalThis`, because Next.js can load the module
  more than once; lint refuses its use in the rest of `src/`.
- Use MusicBrainz IDs for source identities, validate external responses, and
  handle missing fields and incomplete pages without treating them as proof
  that data does not exist. Keep source values and user corrections separate,
  track provenance per field, and preserve legacy values with unknown
  provenance rather than assuming they are safe to overwrite. See
  [ADR 0002](../adr/0002-separate-catalog-values-from-collector-corrections.md).
- Validate MusicBrainz responses with the schemas generated from the
  committed OpenAPI files. Correct the files in the overlay rather than in the
  generated module or the downloaded files; see
  [MusicBrainz schemas](../development.md#musicbrainz-schemas).
- Do not poll for metadata changes. Preserve local browsing and editing when
  the service is unavailable, and report failures and incomplete results
  clearly. Test integrations with controlled responses, not the live service.
