# 06: Build only what the app needs

**Type:** implementation

**What to build:** The fix for [44/14](../../44-retro-findings-focus-design-coverage-and-waiting/issues/14-the-standalone-output-has-the-whole-project.md). `next build` traces the whole project because of `getConfigDirectory` in `src/db/config.ts`, so the standalone output, and with it the Docker image, holds `docs/`, `tests/`, `src/` and the rest. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] `next build` no longer warns that it traces the whole project, and the standalone output has only what the app needs. The Answer names its size before and after.
- [x] `npm run test:standalone` fails when the output holds `docs/` or `tests/`, and passes.
- [x] The output still has the font's license text, the migrations and what the start script needs, and a start with `DISCFOLIO_CONFIG_DIR` set and one without it both work.
- [x] The Docker image builds and starts, or the Answer says that this could not be tried.

## Answer

`getConfigDirectory` has `/*turbopackIgnore: true*/`, and the build no longer
warns. The standalone output, measured on Windows right after `next build`, went
from 90.1 MB to 31.4 MB. Before, it had `.next`, `migrations`, `node_modules`,
`src`, `docs` (53 MB), `tests`, `scripts`, `openapi` and the project's root
files. Now it has `.next`, `migrations`, `node_modules`, `src`, `package.json`
and `server.js`.

The output did not hold everything the start script needs, before this ticket
either: a copy of it outside the repository stopped with "Cannot find package
'@mikro-orm/sqlite'". The build bundles that package and
`@mikro-orm/migrations` into the server, and the start script imports them from
`node_modules`. Only the repository's `node_modules` hid this. The review of the
epic confirmed from the files that the Docker image could not start: the start
script imports both packages, and the Dockerfile copies no `node_modules` but
the output's, which did not have them. Both are now in `serverExternalPackages`, which
puts them and what they need into the output's `node_modules`.

`test:standalone` now starts a copy of the output outside the repository, laid
out as the Dockerfile does it, first with `DISCFOLIO_CONFIG_DIR` set and also
without it. It passes on Windows, and on Linux in WSL, where it was run once
through a temporary test file.

The Docker image was built and started on 2027-01-01, after the review fixes: it
is 311 MB, applies the migration to an empty `/config`, and serves the start page,
its stylesheet and `/api/library`. An image was not built from the code before
this epic.

Seen failing first, with `npm run test:standalone`: on the old build,
"Standalone output must not include docs/"; with only the comment, "Cannot find
package '@mikro-orm/sqlite'". No assertion was removed or weakened; the checks
for a local database and the font license still read the output itself.

### Review of the epic

Three flaws of `test:standalone` were fixed, the first two in
`scripts/standalone-checks.mjs`, with tests in `tests/standalone.test.ts`:

- The check for links that lead out could never fail, as it ran on the copy,
  which has what they point to. It runs on the output now, before the copy. Seen
  failing first: "Missing expected exception".
- Stopping a killed server a second time waited forever, as it has a signal code
  instead of an exit code. Seen failing first: "still waiting" after 5 seconds.
- The copy lacked `public` and `.next/static`. It has them now, and each static
  file that the start page names must be served. With one of them taken away it
  fails with "Standalone must serve /_next/static/…"; before, nothing asked for
  them.
