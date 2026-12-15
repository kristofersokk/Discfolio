# Issue tracker: Local Markdown

Issues and specs live under `.scratch/`.

## Conventions

- Use one directory per feature: `.scratch/<feature-slug>/`.
- Put the spec at `.scratch/<feature-slug>/spec.md`.
- Put each implementation issue in a separate numbered file at
  `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, starting at `01`.
- Every issue list has a `.scratch/<feature-slug>/map.md` linking its issues
  and recording their order, blockers, and status. Keep the map current.
- Record triage state in a `Status:` line near the top of each issue or spec,
  using the strings in `triage-labels.md`.
- Append comments and conversation history under `## Comments`.

## Skill operations

- Publish to the issue tracker: create the appropriate file under the feature
  directory, creating directories as needed.
- Fetch a ticket: read the referenced file.

## Implementing an issue

1. Implement the issue and its acceptance criteria.
2. Run the applicable checks in [development conventions](../conventions.md)
   and ensure they pass.
3. Use the `code-review` skill at medium review depth on all issue changes,
   checking both the issue/spec and repository standards.
4. Fix the review findings and rerun applicable checks until they pass.
5. Record issues, recommendations, or technical debt found during development
   or review as separate local issues with `Status: needs-triage`.
6. Resolve the original issue only after these steps are complete.

## Wayfinding

- The map is `.scratch/<effort>/map.md`; child tickets are separate numbered
  files under its `issues/` directory.
- Record a child's type in `Type:` and its claim/resolution state in `Status:`.
- Record blockers in `Blocked by: NN, NN`; a ticket is unblocked when every
  listed blocker is resolved.
- Choose the first open, unblocked, unclaimed ticket in map order. Claim it by
  setting `Status: claimed`.
- Resolve it by appending an `## Answer`, setting `Status: resolved`, and
  adding a context pointer to the map's Decisions-so-far.
