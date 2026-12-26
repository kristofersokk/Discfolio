# Issue tracker: Local Markdown

Issues and specs live under `docs/epics/`. `.scratch/` is gitignored and
holds only temporary local files, such as test databases.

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
  blockers and status. Add a row when creating an epic, and keep its status in
  step with the spec's `Status:` line.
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
  replaced by [EE/TT](link). Resolved at triage."
- Close a follow-up that will not be done with `wontfix` and a comment saying
  why.

## Skill operations

- Publish to the issue tracker: create the appropriate file under the feature
  directory, creating directories as needed.
- Fetch a ticket: read the referenced file.

## Implementing an issue

1. Implement the issue and its acceptance criteria.
2. Run the applicable checks in [workflow conventions](../conventions/workflow.md)
   and ensure they pass.
3. Record issues, recommendations, or technical debt found during development
   as separate local issues with `Status: needs-triage`.
4. Resolve the issue once these steps are complete.

Code review happens once per epic, not per issue: one combined Standards and
Spec reviewer looks at the whole epic, as the
[workflow conventions](../conventions/workflow.md#agent-workflow-and-token-use) describe. Its
findings are fixed, and recorded as `needs-triage` issues when out of scope,
before the epic is resolved.

## Wayfinding

Statuses are written by `npm run status`; `npm run status:check` (part of
`npm run check`) fails when the files disagree.

- To find the next spec to implement, use `docs/epics/map.md`: the first epic
  that is `ready-for-agent` with every blocker `resolved`. Claim it with
  `npm run status -- NN claimed`, which sets it in the epic map and in the
  spec. Resolve it the same way (`npm run status -- NN resolved`) once it is
  implemented and every check that the [workflow conventions](../conventions/workflow.md) list
  passes locally. When asked to implement several specs, work on every ready
  and unblocked epic at the same time, as
  [Several epics at a time](../conventions/workflow.md#several-epics-at-a-time)
  describes, and repeat until none is left.

- The map is `docs/epics/<NN>-<feature-slug>/map.md`; child tickets are separate
  numbered files under its `issues/` directory. Identify a child by its epic
  and issue numbers when referring to it outside its epic.
- Record a child's type in `Type:` and its claim/resolution state in `Status:`.
- Record blockers in `Blocked by: NN, NN`; a ticket is unblocked when every
  listed blocker is resolved.
- Choose the first open, unblocked, unclaimed ticket in map order. Claim it
  with `npm run status -- NN/MM claimed`, which updates the ticket, the epic
  map and any open follow-up row.
- Resolve it by appending an `## Answer`, running
  `npm run status -- NN/MM resolved`, and adding a context pointer to the
  map's Decisions-so-far.
