# Development conventions

These conventions apply to new and changed code. They describe the checks we
expect contributors to perform, not checks that are all automated today.

## Node.js and dependencies

- Use the Node.js version specified by `package.json` and `.nvmrc`, and npm.
  Install from the committed lockfile with `npm ci`; commit lockfile changes
  when changing dependencies.
- Never read, open, inspect, copy, or print `.env` files or their contents.
  Do not infer, display, log, or commit secret values. For an authenticated
  request explicitly authorized by the user, use credentials only through
  server-side runtime configuration and send them only to the intended service
  using its authentication mechanism; never place them in URLs or client code.
- Use ES modules and `node:` imports for Node.js built-ins. Keep Node-only
  modules and database access on the server, not in client components.
- Scripts that start child processes pass `windowsHide: true`, so that no
  console windows open on Windows, especially for detached background
  processes such as the demo started by `npm run shot`. `npm run windowshide:check`
  (part of `npm run check`) fails on a call in `scripts/` or `tests/` without it.
- Add dependencies only when they solve a real need; prefer existing platform
  and project tools where practical.

## Issue tracking

- Epics live in `docs/epics/<NN>-<feature-slug>/`, each with its spec, map,
  and issues. This is their home; do not create epics under `.scratch/`,
  which is gitignored and reserved for temporary local files such as test
  databases. See [ADR 0003](adr/0003-epics-as-local-markdown.md).
- Number epic directories in creation order, starting at `01`, and keep their
  numbers stable. Number issues separately within each epic.
- The [epic map](epics/map.md) lists every epic with its blockers and status,
  so that an agent can implement several specs one after another. Keep it up
  to date in the same change that causes the update:
    - add a row when an epic is created;
    - update the status when a spec is claimed, resolved or re-triaged, keeping
      it the same as the spec's `Status:` line;
    - update the blockers when they change;
    - list open follow-up issues and remove them once they are resolved.
- Do not edit statuses by hand: `npm run status -- NN/MM <status>` (or
  `NN <status>`) writes a ticket or epic status to its file and its map,
  updates its open follow-up row (removing it once the ticket is `resolved` or
  `wontfix`), warns about a missing map row, and refuses unknown statuses. `npm run status:check`,
  part of `npm run check`, fails when a status differs between files.
- Start each commit subject with the work's number: `NN/MM: ` for work on
  ticket MM of epic NN, as in `12/04: Show owned Releases in their rows`, and
  `NN: ` for work on the epic as a whole, such as claiming or resolving it or
  its review. A merge commit takes the number of the branch it lands in.
  Commits that belong to no epic, such as tooling or convention changes, have
  no prefix.
- Every list of issues must have a map file linking its issues and recording
  their order, blockers, and status. Keep the map current as work progresses;
  follow the [issue tracker conventions](agents/issue-tracker.md) for its
  location and workflow.
- When developing a new spec, identify lasting, reusable decisions and
  propose updates to these conventions. Record agreed working rules here,
  record hard-to-reverse decisions and their reasons as [ADRs](adr/), and use
  the glossary or relevant documentation as appropriate. When a rule here
  follows from an ADR, keep the rule and link the ADR for the reason. Do not
  turn conventions into a history of one-off feature details.
- Use `/mattpocock-skills:grill-with-docs` for discussion and convention
  updates only, not for writing a spec or implementing it. The user invokes
  `/mattpocock-skills:to-spec`, `/mattpocock-skills:to-tickets`, and
  `/mattpocock-skills:implement-spec` when wanted, or the project skills that
  chain them: `/plan-epic` (spec, then tickets) and `/deliver-epic` (spec,
  tickets, then implementation).
- When any grilling session ends, such as `/mattpocock-skills:grill-with-docs`
  or `/mattpocock-skills:grilling`, recommend `/plan-epic` and
  `/deliver-epic` to the user as the next step.
- Use `/mattpocock-skills:to-spec` to create a new spec in a new epic
  directory unless the user explicitly requests otherwise. Do not update an
  existing spec by default. When the agreed work covers unrelated concerns
  that do not belong in a single spec, `/mattpocock-skills:to-spec` may create
  several specs, each in its own epic directory, without asking first.
- `/mattpocock-skills:to-tickets` decides how to split or merge tickets and
  their blocking edges on its own judgement, and publishes them without asking
  for approval of the breakdown first. It still asks when a spec leaves a
  product decision open.
- `/mattpocock-skills:implement-spec` should merge completed spec work to `main`
  and clean up old branches and worktrees by default.
- A spec is implemented only when every check the CI workflow runs has been run
  locally and passes: `npm run format:check`, `npm run lint`,
  `npm run typecheck`, `npm test`, `npm run build`, and
  `npm run test:standalone`. `npm run check` runs those six, the status check
  and the windowsHide check, fast ones first; see [Agent workflow and token use](#agent-workflow-and-token-use).

## Agent workflow and token use

These rules keep agent-driven work, such as
`/mattpocock-skills:implement-spec`, within usage limits without lowering
quality.

- Do epic and ticket work in git worktrees, such as under
  `.claude/worktrees/`. The main repository folder stays on `main`, so the
  user can run `npm run dev` or `npm run demo` there; merge into `main` from
  it without switching branches, and remove the worktrees once the epic is
  merged. A PreToolUse hook (`scripts/branch-guard.mjs`) blocks `git checkout`
  and `git switch` that change the main folder's branch; file checkouts
  (`git checkout -- <path>`) and anything in a worktree are allowed. Hooks read command text from both Git Bash and PowerShell; see
  [Agent shells](development.md#agent-shells).
- The coordinating agent keeps its working directory in the main folder and
  reaches worktrees with `git -C` and absolute paths, which it also gives to
  subagents. The alert-mode flag lives in the shared git folder, so
  `npm run alerts -- on` in the main folder covers hooks run from a worktree.
- After each merge, the coordinating agent runs
  `npm run worktree:clean -- <name>` for the merged worktree
  (`.claude/worktrees/<name>`). It stops processes whose command line or
  working folder is inside the worktree (never itself or its ancestors),
  removes the worktree (deleting the folder itself when `git worktree remove`
  fails with "Invalid argument", as it can on Windows), prunes it and deletes
  its branch when merged: an ancestor of `main` or of another local
  `integration/*` branch. A worktree with uncommitted or untracked files is
  kept and the files are named; `--discard` throws them away. On Windows a
  demo started with relative paths is not found yet (see 25/07).
  Implementers stop every process they start (demo, dev server) before
  reporting.
- Run implementer subagents one at a time. Start the next ticket when the
  previous one reports, unless the user asks for parallel work.
- Start a fresh subagent for each unrelated ticket, and give it pointers to
  the spec, ticket and earlier commits instead of reusing a long-running
  agent. Resume an existing agent only for quick follow-ups on the same work,
  such as another design round.
- Use a smaller model, such as Sonnet, for routine subagent work: prototype and
  screenshot rounds, small style changes, docs edits and resolving tickets.
  Keep the most capable model for hard bugs, data and derivation logic, and
  code review.
- Keep command output short. Use `npm ci --silent` and quiet git options.
  During test-driven work, run only the test files being changed. Run the
  full checks with `npm run check`, or `npm run check -- lint test` for some
  of them. It writes each check's output to `.scratch/check-logs/`, prints
  one line per check, and for a failure prints only the lines that explain
  it, such as the failing tests. Open a log only when those lines are not
  enough, and never read a passing check's log.
- Run the checks once per ticket, after merging the integration branch into
  the ticket branch. Fast-forwarding the integration branch to that
  checked commit needs no rerun. Rerun when a merge combines separate work,
  and before merging an epic into `main` unless its tip is already a checked
  commit. Do not repeat passing runs for extra stability unless diagnosing a
  flaky test.
- **ALWAYS run `npm run check` as a background command**, never in the
  foreground and never chained after other commands in one foreground call.
  The test step alone takes about 17 minutes, longer than an agent's
  10-minute command limit, so a foreground run is cut off or blocks the
  session. Wait for its completion notice instead of polling. After a small fix to a failing
  test, rerun only that test file, then the full check once.
- In design rounds (see
  [User flows and visual clarity](#user-flows-and-visual-clarity)), the agent
  that takes the screenshots checks them; the coordinating agent views only
  the ones it presents.
- After about five rounds of one design round, the coordinating agent starts
  a fresh prototype agent and hands over the current variant, the shot
  command that shows it and the decisions so far, instead of resuming the
  long-running one.
- Review code once per epic, not per ticket: when the epic's tickets are
  done, one combined Standards and Spec reviewer reviews the whole epic,
  rather than two parallel ones.
  The reviewer also checks that every hook script is tested against recorded
  hook input (`tests/fixtures/hook-input/`) for every tool and event its
  settings entry matches, so a wrong field name fails a test.
  The reviewer also checks the built CSS for overrides of shared
  components' look, which only a design round the user approved may change.
- When a review fix changes what the user sees, such as layout, wording or
  an icon, the coordinating agent runs a design round with two options (see
  [User flows and visual clarity](#user-flows-and-visual-clarity)) before
  the fix agent builds it. Fixes with one sensible answer, such as an
  accessible name or a missing focus style, stay with the fix agent.
- Start a fresh conversation for each new epic, and hand over through the
  epic docs instead of a long chat history.
- Run `/mattpocock-skills:retro` on the session at these points, and at no
  others. The agent asks the user to run it, since only the user can:
    - after an epic is merged into `main`, before the next epic starts or the
      conversation is cleared;
    - after a session with a surprise: a flaky or wrongly failing test, a
      wrong edit or merge, a long search for a file or fact, or an agent that
      went off course;
    - after the first run of a new workflow, such as the first design round
      or the first parallel work.
- Approved retro findings become tickets in the
  [issue tracker](agents/issue-tracker.md): one ticket per finding, or an
  epic when there are several, so every developer sees and tracks them.
  They are not kept in notes or agent memory.

## Status messages and the attention signal

- A message to the user that reports progress or ends a turn uses three
  headings, in this order: `## Done` (what finished, with its result),
  `## Next` (what runs now or comes after), and `## Needed from you` (the
  decision or action the user must take, one per line, each a plain question
  or instruction). Include only the sections that have something new; a
  short answer to a question needs no headings. Leaving out Needed from you
  means nothing is needed. Background detail goes under Done or Next, never
  under Needed from you.
- Alert mode: `scripts/attention-signal.mjs` runs as a Claude Code hook (see
  `.claude/settings.json`). While alert mode is on, a turn that ends with
  something under Needed from you, a permission prompt, or a question from the
  agent shows a signal that can be seen from across the room: on Windows a
  full-screen amber window with large text, closed by a click or a key; on
  macOS and Linux a desktop notification.
- Alert mode is off by default and is per repository, not per chat: the
  flag lives in the shared git folder, so any chat that starts or is cleared
  anywhere in the repository (a second window, a worktree session, a headless
  `claude -p` run) turns it off for every chat (see 25/09). At the start of an epic implementation the agent asks the user whether
  to turn it on, and runs `npm run alerts -- on` if they say yes;
  `npm run alerts -- off` turns it off. `CLAUDE_ATTENTION_SIGNAL=off` blocks it
  entirely.
- Every run of the script, with alert mode on or off, appends one line
  (time, event, flag found, reason or none) to `alert-hook.log` in the shared
  git folder beside the flag, keeping at least the last 300 lines. That
  includes `npm run alerts -- on|off` (event `alerts`, `reason=turned on`),
  the SessionStart reset (`reason=reset source=startup|clear`), the
  `CLAUDE_ATTENTION_SIGNAL=off` opt-out (`reason=disabled-by-env`) and input
  that is not JSON (`reason=bad-input`). When an alert is missing, look there
  first: no line means the hook did not run; `flag=no` means alert mode was
  off, and the latest `alerts` or `reset` line says what turned it off.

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
- Use the domain terms in the [glossary](glossary.md) for concepts in code.
  Keep functions and modules focused, and favor clear names over comments that
  restate the code.
- Prefer server components; introduce client components when interactivity or
  browser APIs require them. Pass plain data rather than ORM entities across the
  server/client boundary.
- Check the installed Next.js documentation when using its APIs and
  conventions; this project may use a newer version than familiar examples.

## Linting and formatting

- **NEVER run Prettier** (`prettier`, `npx prettier`, an editor's Prettier
  command), not even with `--check`. **Oxfmt is the only formatter**: use
  `npm run format` and `npm run format:check`, or `npx oxfmt` on named
  files. Prettier formats Markdown and tables differently, so its warnings
  are wrong for this project and its writes undo Oxfmt's formatting. Agents
  have reached for Prettier several times; do not.
- Run `npm run lint`, `npm run format:check`, and `npm run typecheck` before
  considering a change complete. Use `npm run lint:fix` and `npm run format`
  to apply supported fixes.
- Follow the checked-in Oxlint and Oxfmt configuration rather than maintaining
  a separate set of manual formatting rules. Avoid disabling rules unless
  necessary; explain a narrow exception where it is used.

## Testing

- Use the existing Node.js test runner and `node:assert/strict`. Add focused
  tests for new behavior and bug fixes, including relevant failure and edge
  cases. Test observable behavior rather than implementation details.
- Keep tests isolated and repeatable: use temporary storage for database tests,
  restore changed environment variables, and close resources and clean up.
  Do not depend on a developer's real collection or network services.
- Name test files for Node's test discovery (for example `*.test.ts`) so
  `npm test` runs them, including browser tests. Run `npm test` for code changes
  and `npm run build`
  when changes affect the application or its deployment. Also check standalone
  deployment when changing the persistence setup.
- There is no coverage threshold; prefer meaningful tests over tests written
  solely to increase a percentage.
- Test a UI ticket through browser tests that hold the app's API responses
  under the test's control. Test a logic ticket through the module's
  exported functions.
- Browser tests find elements by role, accessible name or a `data-slot`
  hook, never by SVG shapes, attributes like `fill`, or markup order inside a
  component. A component that tests need to inspect exposes `data-slot` and
  state attributes such as `data-filled`.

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
- Use MusicBrainz IDs for source identities, validate external responses, and
  handle missing fields and incomplete pages without treating them as proof
  that data does not exist. Keep source values and user corrections separate,
  track provenance per field, and preserve legacy values with unknown
  provenance rather than assuming they are safe to overwrite. See
  [ADR 0002](adr/0002-separate-catalog-values-from-collector-corrections.md).
- Validate MusicBrainz responses with the schemas generated from the
  committed OpenAPI files. Correct the files in the overlay rather than in the
  generated module or the downloaded files; see
  [MusicBrainz schemas](development.md#musicbrainz-schemas).
- Do not poll for metadata changes. Preserve local browsing and editing when
  the service is unavailable, and report failures and incomplete results
  clearly. Test integrations with controlled responses, not the live service.

## Responsive design

- Design and check UI changes at phone, tablet, and desktop widths. Keep
  navigation, content, and controls usable as the layout adapts.
- Use purposeful animations or transitions for most visible UI changes,
  including artwork changes and dialogs. Respect reduced-motion preferences
  and avoid delaying or obscuring content and interaction.
- Place links to external services in a three-dot menu rather than displaying
  them as standalone links. Keep ordinary in-app navigation accessible.

## User flows and visual clarity

- Start UI work from the user's goal and the path to complete it. Keep the
  page's purpose, important information, and primary action easy to identify;
  group related content and use descriptive headings, labels, and action text.
- Remove repeated or unnecessary steps, but do not optimize for click count
  alone. Evaluate task completion, time, errors, user understanding, and
  accessibility; preserve meaningful choices, context, and recovery.
- Use progressive disclosure for genuinely secondary information, not to hide
  content most users need. Keep controls recognizable and their outcomes clear.
- Every new view must be reachable from the synthetic-data demo at `/demo`.
  Add representative fixtures and a link from that page when introducing a
  view or a materially different view state. Start the isolated demo with
  `npm run demo`.
- Choose every visual design change with the user in rounds, before the
  change is built for real:
    1. Prototype two candidates in demo mode as throwaway code, using demo
       data, or hard-coded mock data where the real data does not exist yet.
       Skip tests, checks and code review while prototyping. Prototypes reuse
       shared components, such as `FormatSelector`, `ReleaseArtwork` and the
       Release row pieces, in their existing look; changing a shared
       component's look is a design question of its own, shown to the user
       as a candidate. Prototype small
       visual variants, such as an icon, colour or spacing, by injecting
       them into the running demo page (for example a style or DOM change
       made through Playwright) instead of editing source.
    2. Show each candidate as real screenshots, cropped to the part of the UI
       that changed, with the changes outlined (`npm run shot`; see
       [Demo mode](development.md#demo-mode); use a named recipe from
       `scripts/shot-recipes/` with `--recipe <name>` where one fits, and
       add a recipe when a view will be shot again): at desktop width first, and at
       mobile width too once a direction is chosen.
       Never use text or ASCII mockups. Let the user choose one and give
       feedback, revise the prototype, and show it again. Finish only when the
       user likes the design and has no further suggestions.
    3. Then build the chosen design properly: with the real data, accessible,
       covered by tests, passing every check and reviewed. Delete the
       prototypes.
    4. Review the built design as the next rule describes, so that changes
       from real data or accessibility work are confirmed, and record the
       final choice in the issue.
- Review every UI change in demo mode before its issue is resolved, whether
  or not it went through a design round: start `npm run demo`, check the
  change at desktop (1280 px wide) and mobile (390 px wide) widths, and attach
  screenshots at both widths to the issue's Answer, taken with
  `npm run shot` (cropped to the changed part with the changes outlined, as in
  step 2).
- The agent never picks a design on the user's behalf; when the work runs in
  subagents, the orchestrating agent shows the candidates and relays the
  feedback.
- See the research on [modern UI, accessibility, and UX](research/modern-web-ui-style-trends-accessibility-and-ux-re.md),
  [decluttering](research/ui-decluttering-guidance.md), and
  [task flows, visual clarity, and action priority](research/task-flows-visual-clarity-and-action-prioritization.md).

## Theme and components

- Use the semantic color utilities defined in `src/app/theme.css`, such as
  `bg-background`, `bg-surface`, `text-foreground`,
  `text-muted-foreground`, `text-tertiary`, and `border-border`.
- When creating or reworking UI, first consider existing shared components and
  the available Base UI components. Prefer an appropriate, use-case-specific
  component over composing simpler UI parts when it fits the interaction.
- Add UI components with `npx shadcn@latest add <component>`. Generated source
  lives in `src/components/atoms` and is maintained in this repository; review
  generated source and theme changes before accepting them.
- Use the shared class-merging helper in `src/lib/utils.ts`.
- Share components for visual consistency and testability, not only for less
  code. Shared components follow atomic levels: atoms, molecules, organisms
  and templates; pages stay Next.js routes. Decide what to share by meaning,
  using judgement in reviews:
    - One concept is one component: never duplicate its markup, even within
      one view.
    - Atoms, primitives such as buttons, inputs, chips and the image
      placeholder, are always shared.
    - A molecule or organism stays next to its view until it is used three
      times, or twice across views; then it becomes shared.
    - Templates and the app frame, such as the sidebar, are shared by nature.
    - Things that only look alike but mean different things stay separate.
- Shared components live in `src/components/atoms`, `molecules`, `organisms`
  and `templates`; shadcn generates into `atoms`. Import them with the `@/`
  alias. Nothing else moves up front: a component moves in when it becomes
  shared.
- Show shared components in a dev-only gallery page rather than Storybook.
  Revisit Storybook when there are more than about 30 shared components or
  when visual regression tests are wanted.
- Never nest thin borders: a bordered item must not sit inside a bordered
  container, such as an outlined card inside an outlined panel. Chips, badges
  and form fields are small inline elements and are exempt. Separate each
  level by one means only, for example dividers between plain rows in one
  container, borderless surfaces, or outlined cards with no outer box. New UI
  must follow this, and existing UI that still has the pattern loses it when
  that UI is next changed. Known places are tracked in
  [12/05](epics/12-releases-list-and-shared-format-selector/issues/05-remove-nested-thin-borders-elsewhere.md).
- Show subsections as groups. When a form, dialog or panel has a subsection,
  such as a choice with its options or a text field with its label and hint,
  keep the group's elements close together and leave clearly more space
  between groups and around the title, description and actions. Give the
  group label a subsection-heading style and mark the group up as a
  `fieldset` with a `legend`, or as a labelled group. If spacing alone does not
  set it apart, use a subtle tinted background, never a border. A control that
  belongs to one option, such as a name field for "New…", sits under or inside
  that option.
- A format filter over Releases, such as the album page's Releases list and
  the collection dialog's exact Release picker, uses the shared
  `FormatSelector`'s segmented look, the Releases list's selector. The Library
  and Wishlist page filters keep the pills look.
- Show loading with the shared `Skeleton` and `Spinner` components. A data
  load whose final layout is known shows a Skeleton of that layout. An action
  shows a Spinner on the control that started it: give a `Button` `pending`,
  which shows the Spinner before the unchanged label, disables the button and
  keeps its width. Text-only loading messages, such as "Loading..." or a label
  swapped for "Saving…", are not the visible loading state; keep that text
  only as a visually hidden status, set `aria-busy` on a loading region, and
  let the error and retry message replace a failed load's Skeleton.
- Every text button that starts an asynchronous action, such as saving,
  adding, removing, creating, deleting, searching or refreshing, is a `Button`
  with `pending` by default. A pending `Button` also ignores a second press
  made before it renders as disabled, so the action runs once. Exceptions:
  buttons that only open or close a dialog or menu, navigation, instant local
  changes, menu items, which close their menu (a running album refresh still
  shows the Spinner in its disabled item), and a Retry that brings its
  loading region back.
- The `font-sans` utility uses Inter, downloaded at build time and self-hosted
  through Next.js. Building requires access to Google Fonts.

## Image analysis

- Perform image analysis locally, without sending images to external analysis
  services. Downloading source images is permitted.

## Accessibility

- Aim for WCAG 2.2 AA in new and changed UI. Use semantic HTML, logical heading
  order, descriptive links and buttons, and labels for form controls. Provide
  useful alternative text for informative images and empty alt text for
  decorative images.
- Make functionality usable with a keyboard, with a visible focus indicator and
  a logical focus order. Do not rely on color alone to convey information.
  Associate validation errors with their fields and make status changes
  available to assistive technology where appropriate.
- For UI changes, check keyboard operation and focus, inspect at narrow
  viewports and 200% zoom, and measure relevant color contrast: at least 4.5:1
  for normal text, 3:1 for large text, and 3:1 for necessary non-text UI
  indicators. Spot-check changed interactive flows with a screen reader.
- No dedicated automated accessibility check is configured yet. An automated
  scan can supplement these checks, but does not replace manual testing.
- Use concise, dismissible success toasts for operation confirmation. Keep
  failures visible beside the affected content or fields, expose them as
  accessible alerts, and retain a clear retry or recovery action; a toast must
  not be the only way to discover or recover from an error.
- Give dialogs visible labels and field-associated validation, consistent
  action spacing, keyboard access, and predictable focus entry and restoration.
  Style scrollbars with clear contrast while preserving native scrolling.

## Database

- Follow the [SQLite data access guidance](database.md#sqlite-data-access):
  use decorator-free `defineEntity` schemas, register entities in
  `src/db/config.ts`, and use repositories on the Node.js server.
- Generate and review migrations for schema changes, commit them with the
  related code. From the first tagged release on, test supported upgrades
  against representative existing data.
  `npm run dev`, `npm start` and Docker apply pending migrations on startup,
  after backing up an existing database. See the [database guide](database.md)
  for commands.
- Until the first tagged release, change the baseline migration
  (`001-create-schema`) in place for schema changes and recreate local
  databases; see [the database guide](database.md#creating-and-applying-migrations).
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
