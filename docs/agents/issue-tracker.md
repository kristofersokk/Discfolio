# Issue tracker: Local Markdown

Issues and specs live under `docs/epics/`. `.scratch/` is gitignored and
holds only temporary local files, such as test databases, never epics. See
[ADR 0003](../adr/0003-epics-as-local-markdown.md).

## Conventions

- Use one directory per epic: `docs/epics/<NN>-<feature-slug>/`. Assign the next
  unused number in creation order, starting at `01`; never renumber or reuse
  an existing epic number.
- Put the spec at `docs/epics/<NN>-<feature-slug>/spec.md` and prefix its title
  and the map title, if present, with the epic number.
- Put each implementation issue in a separate numbered file at
  `docs/epics/<NN>-<feature-slug>/issues/<NN>-<slug>.md`, starting at `01`
  independently within each epic.
- `docs/epics/map.md` lists every epic in implementation order with its
  blockers and status, so that an agent can implement several specs, together
  where the blockers allow it. Keep it up to date in the same change that
  causes the update:
    - add a row when an epic is created;
    - update the status when a spec is claimed, resolved or re-triaged, keeping
      it the same as the spec's `Status:` line;
    - update the blockers when they change;
    - list open follow-up issues and remove them once they are resolved.
- Every issue list has a `docs/epics/<NN>-<feature-slug>/map.md` linking its
  issues and recording their order, blockers, and status. Keep the map current.
- Record triage state in a `Status:` line near the top of each issue or spec,
  using the strings in `triage-labels.md`.
- Append comments and conversation history under `## Comments`.

## Triaging follow-ups

Agents find work through the epic map, never through open follow-ups, so a
follow-up's work moves into an epic when it is triaged:

- Write the work as a ticket in a new or not-yet-claimed epic. The ticket
  links its follow-up ("The fix for NN/MM", "The work of NN/MM"), and the
  epic's spec names the follow-ups it replaces under Further Notes. Never add
  tickets to an epic that another agent has claimed.
- Resolve the follow-up at triage with `npm run status -- NN/MM resolved`,
  after appending a comment: "YYYY-MM-DD: Decided in the follow-up triage;
  replaced by EE/TT, linked to that ticket. Resolved at triage."
- Close a follow-up that will not be done with `wontfix` and a comment saying
  why.

## Skill operations

- Publish to the issue tracker: create the appropriate file under the feature
  directory, creating directories as needed.
- Fetch a ticket: read the referenced file.

## Implementing an issue

Follow the steps in
[Building a ticket](../conventions/implementer.md#building-a-ticket), from the
claim to the report. Code review happens once per epic, not per issue; see
[Review](../conventions/coordinator.md#review).

## Wayfinding

Do not edit statuses by hand: `npm run status -- NN/MM <status>` (or
`NN <status>`) writes a ticket or epic status to its file and its map,
updates its open follow-up row (removing it once the ticket is `resolved` or
`wontfix`), warns about a missing map row, and refuses unknown statuses.
`npm run status -- --sync` sets every map's statuses from the files and
rebuilds the Open follow-ups table, as after a
[map conflict](../conventions/coordinator.md#worktrees). An issue with any
status but `resolved` or `wontfix` counts as open there, `claimed` included.
`npm run status:check`, part of `npm run check`, fails when a status differs
between files, or when a local `integration/NN-*` branch exists for an epic
that `main`'s map does not show as `claimed` or `resolved`.

- To find the next spec to implement, use `docs/epics/map.md`: the first epic
  that is `ready-for-agent` with every blocker `resolved`. Claim it with
  `npm run status -- NN claimed`, as
  [Starting an epic](../conventions/coordinator.md#starting-an-epic) describes,
  and resolve it with `npm run status -- NN resolved` once it meets
  [Landing an epic](../conventions/coordinator.md#landing-an-epic). When asked
  to implement several specs, follow
  [Several epics at a time](../conventions/coordinator.md#several-epics-at-a-time)
  and repeat until none is left.

- The map is `docs/epics/<NN>-<feature-slug>/map.md`; child tickets are separate
  numbered files under its `issues/` directory. Identify a child by its epic
  and issue numbers when referring to it outside its epic.
- Record a child's type in `Type:` and its claim/resolution state in `Status:`.
- Record blockers in `Blocked by: NN, NN`; a ticket is unblocked when every
  listed blocker is resolved.
- Choose the first open, unblocked, unclaimed ticket in map order. Claim
  and resolve it as
  [Building a ticket](../conventions/implementer.md#building-a-ticket)
  describes.
