# Local development

## Requirements

- Node.js 26 and npm
- On Windows, Visual Studio 2022 Build Tools or newer with the "Desktop
  development with C++" workload. `npm ci` builds `better-sqlite3` from
  source, and node-gyp does not support older toolchains such as Visual
  Studio 2017.

Install dependencies and prepare Playwright:

```sh
npm ci
npx playwright install chromium
```

`npm ci` also points Git's `core.hooksPath` at `.githooks/`, so that every
commit and merge runs the quick check; see
[Check levels](conventions/implementer.md#check-levels). It leaves a different
`core.hooksPath` that you have set alone and says so.

Start the development server:

```sh
npm run dev
```

Open http://localhost:47183. The backend health endpoint is available at
http://localhost:47183/api/health. Set `PORT` to override the local default.
The local database defaults to `.data/discfolio.sqlite`; set
`DISCFOLIO_CONFIG_DIR` to use another directory. The first start creates and
migrates the database, and every start applies pending migrations before the
server starts, backing up an existing database first; see
[Applying migrations on startup](database.md#applying-migrations-on-startup).

## Demo mode

Run `npm run demo` to start the application with deterministic real-catalog
fixture data and local mock catalog and artwork services. Open the printed
`/demo` URL to navigate the Library, Wishlist, album details, search modes,
and artist discography. The preview uses a fresh temporary database and removes
it when the server exits; it does not use or alter the local collection
database. Collection browsing stays usable offline from seeded text while
Release and artwork details are loaded lazily and may show honest placeholders
when source data is unavailable. The first start downloads cover art and the
linked Artist's portrait into `.scratch/demo-artwork/` in the background
(gitignored and reused on later starts). A failed download is tried again on
the next start, and a cover the source does not have after 7 days; delete
`missing.json` in that folder to try those at once. The Artist description of
RAYE is real Wikipedia text, kept in `src/demo-mode/fixtures.ts` with its source
and licence. The app asks Wikipedia at the root that `DISCFOLIO_WIKIPEDIA_URL`
names, or at the public one without it; the demo sets it to its own mock service,
as it does for [the other services](api.md#isolated-integration-tests). Tests point
`DISCFOLIO_DEMO_ARTWORK_DIR` at an empty folder and set
`DISCFOLIO_DEMO_ARTWORK_DOWNLOAD=0`. The demo builds into `.builds/demo` instead of
`.next`, so it can run alongside `npm run dev`.

A demo records its process ID in `.scratch/demo.json` as soon as it starts,
adds its URL once the server is ready, and removes the file on every exit. A demo with another
build name in `DISCFOLIO_NEXT_DIST_DIR`, as tests start, uses
`.scratch/<name>.json` instead, so the two do not see each other. Starting
`npm run demo` while a recorded demo is still running prints that demo's URL
instead of starting a second one, or says that the demo is still starting; of
demos started at the same time only one runs. `npm run demo -- --stop` stops the recorded
process tree and removes the record; it says so if no demo is recorded or the
process is already gone (and then removes the stale record). The recorded
process counts as the demo when it runs `demo-mode.mjs` and started before the
record was written; a process that got the same id later is left alone. On start, the
demo also removes `discfolio-demo-*` temporary folders older than a day, left
by demos that crashed. A folder whose `demo.pid` names a running process is
kept, so a long-running demo of another checkout keeps its folder.

`npm run shot` takes cropped screenshots of the demo for design
rounds and UI reviews:

```sh
npm run shot -- --url /demo --selector "h1" --selector "h2" \
  --widths 1280,390 --out .scratch/shots/demo
```

It writes `<out>-<width>.png` per width and prints the paths. A relative
`--url` is resolved against the running demo; if none is running, `shot`
starts one in the background and leaves it running for later shots (stop it
with `npm run demo -- --stop`). That demo writes its output to
`.scratch/demo.log`; if it exits before it is ready, `shot` fails at once and
prints the end of it. The crop is the union of all `--selector`
matches plus padding. Nothing is drawn on the page; `--outline <css>` puts a red
outline on its matches, for the rare picture that needs one.
Optional: `--wait <css>` waits for an element after the page has loaded, and
`--timeout <ms>` (default 30000) limits each wait. A crop that fits the viewport is
captured without a full-page screenshot, so fixed dialogs keep their layout.
`--height <px>` (or the `SHOT_HEIGHT` environment variable; default 900) sets a
taller viewport, so a long dialog fits the crop. The Next.js dev indicator is
hidden in the shot browser only, on every page a click loads too; the dev server
still shows it to people browsing. Git Bash rewrites a leading `/` in `--url`
into a Windows path; `shot` turns it back.

Three repeatable options act on the page before the crop is measured, in the
order given:

- `--click <css>` clicks an element, such as a button that opens a dialog;
- `--press <key>` presses a key, such as `Escape`, `Tab` or `Shift+Tab`
  ([Playwright's names](https://playwright.dev/docs/api/class-keyboard#keyboard-press)),
  on the element that has the focus;
- `--hover <css>` points at an element, such as one with a tooltip. The pointer
  stays there for the picture unless a click follows, and `shot` waits for the
  `--selector` matches to appear. Without it, the pointer is moved off the page,
  so no hover state shows.

```sh
npm run shot -- --url /albums/86b4651b-a6ea-3ac2-ba99-dcac079938d2 \
  --click 'role=button[name="Album actions"]' --press ArrowDown \
  --selector "[role=menu]" --out .scratch/shots/menu-key
npm run shot -- --url /gallery --hover 'role=button[name="top"]' \
  --selector "[data-slot=tooltip]" --out .scratch/shots/tooltip
```

Three more repeatable options change how the browser's requests end, for images
as well as API calls:

- `--hold <url-pattern>` leaves them unanswered while the picture is taken, to
  show a loading state;
- `--fail <url-pattern>` makes them fail, as without a network;
- `--answer "<url-pattern> <status> [<file>]"` answers them with the status and
  the file as the body. The file's extension gives the content type, and its
  path is relative to the project folder.

```sh
npm run shot -- --url / --hold "**/api/library" --selector main \
  --out .scratch/shots/library-loading
npm run shot -- --url / --answer "**/api/library 503 .scratch/busy.json" \
  --selector main --out .scratch/shots/library-busy
```

The pattern is a [Playwright URL glob](https://playwright.dev/docs/network#glob-url-patterns),
matched against the whole URL. A pattern that no request matches fails the
shot. If several match, `--answer` goes before `--fail` and `--fail` before
`--hold`; among the same option, the last one given goes first. Requests that the
app's server makes itself, such as to MusicBrainz, are out of reach. With any of
the three, `shot` does not wait for the network to be idle, only for half a
second without any other open request. With `--hold`, a pulsing or spinning
element is taken at the start of its animation.

The three options change requests from the first one on.
`--changes-after <steps>` starts them only after that many `--click`, `--press`
and `--hover` steps, counted in the order given; `0` starts them once the page
has loaded and `--wait` has matched. It needs at least one of the three. Use it when a later request asks for the
same URL as an earlier one, such as a refresh of a list that has loaded:

```sh
npm run shot -- --url /artists/<id> \
  --click 'role=button[name="Artist actions"]' \
  --click 'role=menuitem[name="Refresh discography"]' \
  --hold "**/api/artists/*/discography*" --changes-after 1 \
  --selector main --out .scratch/shots/artist-refreshing
```

`--recipe <name>` loads the options from `scripts/shot-recipes/<name>.json`
(keys: `url`, `selectors`, `outline`, `widths`, `out`, `wait`, `steps`,
`holds`, `fails`, `answers`, `changesAfter`, `timeout`, `height`); any flag on the command line
replaces the recipe's value, and a repeatable one the whole list. `steps` is the
list of clicks, keys and hovers, such as
`[{ "click": "text=Edit" }, { "press": "Escape" }]`, which any `--click`,
`--press` or `--hover` replaces; a recipe that only clicks may have `clicks`, a
list of selectors, instead. `answers` has the same texts as `--answer`. Steps and
`wait` may be Playwright selectors such as `role=button[name="Album actions"]`, but
`selectors` and `outline` must be CSS (they are measured with
`document.querySelectorAll`). `collection-dialog` shows the Library dialog of the demo
album with three Editions, two exact Release pickers open:

```sh
npm run shot -- --recipe collection-dialog
npm run shot -- --recipe collection-dialog --widths 390 --out .scratch/shots/after
```

`component-gallery` shows the component gallery at `/gallery`, which lists every shared component in all its variants and states. The route works in `npm run dev` and in demo mode (the demo page links to it) and is not found in production builds.

`npm run sheet` puts screenshots on one labelled sheet, for a design round:

```sh
npm run sheet -- .scratch/sheet.json .scratch/sheet.png
```

```json
{
    "title": "Release row",
    "columns": ["Today", "A", "B"],
    "rows": [
        {
            "name": "Library, 390 wide",
            "cells": [
                ".scratch/shots/today-390.png",
                {
                    "label": "A: tinted strip",
                    "picture": ".scratch/shots/a-390.png"
                },
                {
                    "label": "B: badge, enlarged 3x below",
                    "picture": [
                        ".scratch/shots/b-390.png",
                        ".scratch/shots/b-3x.png"
                    ]
                }
            ]
        }
    ]
}
```

Each row has one cell per column. A cell is a picture's path, an object with a
`label` and one `picture` or a list of them, stacked, or `null` for none; cells
left off the end of a row are empty too. `title` and `label` are optional, and
`\n` breaks a row's `name`. Paths are relative to the current folder, and
pictures are PNG or JPEG. Pictures keep their size, with the column headings
and labels above them and nothing drawn over them. A missing picture fails with
its path, and nothing is written.

To try the app with the same demo collection in the local database instead,
run `npm run db:seed-with-demo-data`, then `npm run dev`. The command uses
the configured directory (`DISCFOLIO_CONFIG_DIR`, else `.data`), creates the
database if needed, applies pending migrations the same way startup does, and
prints the database path and what it added. It needs a database without
collection data: it refuses, leaving the database unchanged, when there are
any saved Albums, Copies or Wishlist selections. Run `npm run db:destroy`
first to empty one.

## MusicBrainz schemas

`src/catalog/musicbrainz-schemas.gen.ts` holds Zod schemas of the MusicBrainz
responses, generated from OpenAPI files. Do not edit it by hand: a test fails
when it differs from what the generator produces.

- `npm run musicbrainz:download` downloads the MusicBrainz OpenAPI files that
  apis.io publishes into `openapi/musicbrainz/apis-io/`, one per entity that
  Discfolio calls. They are committed as downloaded, and are not formatted.
  Add an entity to the script when the client starts calling it.
- `openapi/musicbrainz/overlay.yml` corrects what the files get wrong or leave
  out. It is a JSON Merge Patch applied to the merged files; give every
  correction a comment with its evidence, and a case in
  `tests/musicbrainz-schemas.test.ts`.
- `npm run musicbrainz:generate` merges the files, applies the overlay and
  writes the formatted schemas with `@hey-api/openapi-ts`. Run it after
  downloading or changing the overlay, and review the diff.

## Agent shells

Agent sessions here run commands through both Git Bash and PowerShell. A hook
or script that reads command text must handle both shells' syntax (quoting,
`;` and `&&` separators, `-C <path>` and `Set-Location`) and both path
forms: `/c/Users/...` and `C:\Users\...` (also `C:/Users/...`). Split
command text with `shellCommands` in `scripts/shell-commands.mjs`, which reads
both syntaxes, instead of with regular expressions, and read past prefixes such
as `env X=1` with `withoutPrefixes`, and into `bash -c` with `nestedCommand`,
from the same file. Normalize paths before comparing them. The branch guard missed both in 16/03, so test
a hook against a command written for each shell. Tests that compare paths
follow the [testing rules](conventions/code.md#testing).

Delete by a literal path, such as `rm .scratch/shots/old.png`. When a variable
has to be in the path, write it as `"${VAR:?}"` in Bash, so that an empty or
unset variable stops the command. Claude Code's safety check refuses a delete
whose target could expand to a root folder, such as `rm $M/$p`, where two
empty variables leave `/`, and it refuses the whole command, together with
everything else in it.

Claude Code kills every process a hook started when the hook exits, detached
ones included. On Windows, start one that must outlive the hook through WMI,
as `scripts/attention-signal.mjs` does for its window.

## Checks and production runs

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run test:standalone
npm start
```

Two commands run these checks together: `npm run check:quick` (the fast
checks, in seconds) and `npm run check` (everything CI runs, in about 2
minutes). See [Check levels](conventions/implementer.md#check-levels).
`npm run check:wait` waits for a check or test run of the same worktree that goes
on in the background, and prints its result.

`npm run test:standalone` copies the standalone output of `npm run build` out of
the repository, lays it out as the Dockerfile does, with `public` and
`.next/static`, and starts it there, so that nothing the output lacks is found in
the repository. It fails when the output holds `docs/` or `tests/` or a link that
leads out of it, and when a static file that the start page names is not served.

`npm start` prepares the standalone output, applies pending migrations like
`npm run dev`, and starts the server.

Oxlint checks JavaScript and TypeScript, including React and Next.js rules.
Oxfmt formats the project; run `npm run lint:fix` or `npm run format` to apply
fixes. Both run independently of the Next.js build.

GitHub Actions runs `npm run check` on pushes and pull requests, and uploads
`.scratch/check-logs/` as the `check-logs` artifact when a check fails. GitHub
shows logs and artifacts only when signed in, so there the check also prints an
annotation for each failing test, or for a failed check without tests, up to the
10 that GitHub keeps for a step. `npm run ci:status` waits for the run of the
commit at `origin/main` and prints its result, link and annotations. It needs no
account, and makes at most one request a minute while it waits, because GitHub
allows 60 an hour without one.

`npm test` discovers tests automatically,
including browser tests that start an isolated application with a temporary
database and mocked catalog and artwork services. `npm test` preloads
`tests/setup/`, which resolves the `tsconfig.json` path aliases (`@/*` and
`@migrations/*`) and points
`DISCFOLIO_CONFIG_DIR` at a throwaway directory, so tests never use the local
`.data` database. It first builds the app once into `.builds/test`, where the
browser tests start production servers, so they can run alongside
`npm run dev`. `npm run test:files -- <file>` runs test files without that
build, for tests that do not start the app, and refuses a named app test. Both run several test files at a
time: half the cores, at most six, so that other work still has room.
Both also
[wait for other test runs and full checks](conventions/implementer.md#check-levels)
on the machine to end.
`DISCFOLIO_TEST_CONCURRENCY` sets another number, for example 1 to debug one
file after another. Each test process has a throwaway config directory of its
own. Every Next build other than `.next` lives under
`.builds/<name>`: `DISCFOLIO_NEXT_DIST_DIR` takes the name (lowercase letters
and hyphens). `npm run typecheck` runs `next typegen` first because
`next-env.d.ts` is generated and not tracked. On Linux, Playwright may
also require system libraries; `npx playwright install --with-deps chromium`
installs them.

### Tests on Linux from Windows

`npm run test:linux -- <test files>` runs test files in WSL, as CI runs them on
Linux. It needs WSL with a default distribution that has Bash; the login shell
does not matter. An app test gets the test build and Chromium.

`npm run test:linux -- --changed` runs the [app tests](conventions/code.md#testing)
(`*.app.test.ts`), and so every browser test, that are new or differ from the
merge base with `main`, committed or not. When there are none, it says so and
succeeds. On `main` itself only uncommitted changes count, so run it before the
epic is merged.

- It copies the tracked and new files of the worktree, never a `.env` file, into
  a new folder in `/tmp`, with the line endings and file modes that a checkout on
  Linux has. The copy is removed at the end, also when the tests fail or the
  command is stopped, together with any process still working in it.
- A forced stop on Windows, such as `taskkill /T /F`, also ends the run in WSL: its
  script notices, stops its processes and removes its folders within seconds. If
  the script itself is killed there, or WSL is shut down, they stay until the next
  run, which starts by removing the `discfolio-linux-…` folders of runs that have
  ended, and the processes still working in them, and says so. While another run
  goes, from any worktree, it keeps them all and leaves the rest to a later run.
- The temporary files of the tests, such as their databases, are in a folder in
  `/dev/shm`, in memory, and are removed too. On the disk, a database commit can
  wait for seconds while the system writes what the install and the build left,
  and tests then fail with timeouts.
- Node.js in the version of `.nvmrc`, Playwright's Chromium and npm's cache are in
  `~/.cache/discfolio-linux-tests` in WSL. The first run downloads them. A
  Node.js that fits `.nvmrc` stays in use; delete `node` in that folder to get
  the newest release.
- It installs nothing for the whole system. When system packages are missing, it
  names them and runs no test; install them in WSL yourself. Missing fonts stop
  nothing. CI installs the fonts Playwright recommends, so text can differ a
  little in width from there.
- It takes its turn with [full checks](conventions/implementer.md#check-levels):
  it prints `wait` and starts when the running one ends.
