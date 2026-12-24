# 15: Collection dialog clarity

Status: resolved

## Problem Statement

The collection dialog stacks three levels: each Edition, its owned formats,
and its exact Releases with their own format tabs. All three look alike, so
it is hard to see which formats and Releases belong to which Edition, and
where one Edition's choices end and the next begin. This is worst on phones.

## Solution

Redesign the dialog so each Edition and its choices read as one group, with
its formats and exact Releases visibly nested under it, following the
conventions' rule that subsections are shown as groups and the rule against
nested thin borders. The design is chosen by the user from prototypes, then
built.

## User Stories

1. As a collector, I want each Edition's formats and exact Releases grouped under it, so that I can tell what I am choosing for which Edition.
2. As a collector, I want the exact Release picker set apart from the format choices, so that I can tell the two kinds of choice apart.
3. As a collector on a phone, I want the dialog to stay readable and inside the screen, so that I can make choices without scrolling sideways.
4. As a screen-reader user, I want each Edition's group named, so that I know which Edition a choice belongs to.

## Implementation Decisions

- The dialog's behaviour, data and saving stay as they are; only its layout
  and grouping change.
- The design follows the conventions' visual design rule: two prototypes, real
  screenshots at desktop first and phone once a direction is chosen.

## Testing Decisions

- Browser tests check that each Edition's choices sit in a group named for the
  Edition, selecting by role and accessible name.

## Out of Scope

- Changes to what can be chosen or saved.

## Further Notes

Raised by the user after epic 13 (2026-12-23), from the phone screenshot of
the loaded Release picker.

## Comments

### Handover, paused 2026-12-24

Paused at the user's request to save tokens. State to resume from:

- **Worktree:** `.claude/worktrees/15-collection-dialog`. The main folder
  stays on `main`.
- **Branches:**
    - `integration/15-collection-dialog` holds 15/01 (resolved; chosen design in
      its Answer) and 15/02 (built and resolved; all seven checks passed on it).
    - `fix/15-review` holds the epic review fixes as one unchecked WIP commit,
      `15: WIP review fixes`. The fix agent was stopped partway through.
    - `proto/15-01` is the throwaway prototype; delete it when the epic is
      merged.
- **Review findings** (combined Standards and Spec review of the whole epic),
  all edited in the WIP commit and none verified yet:
    1. The Release checkbox's accessible name lacks the formats; add them in a
       hidden span. A test assertion is needed.
    2. `ReleasePickerSkeleton` should mirror the new Release row layout.
    3. Release covers load while the picker is collapsed; render the artwork
       only while the picker is open (`onToggle`).
    4. A heading level is skipped: the Release titles are no longer `h4`.
    5. The details line is shared between the album page row and the dialog.
    6. `ReleaseDetailChips` renders nothing when everything is unknown.
    7. Restore the approved design: the segmented selector unrestyled, as on
       the album page, and readable placeholder text on phones.
    8. The `details h4` test selector is replaced by a role or name selector.
- **Remaining steps:**
    1. Review the WIP diff (`git diff integration/15-collection-dialog
       fix/15-review`) and finish each finding.
    2. Run the touched browser tests, then retake
       `screenshots/15-02-built-1280.png` and `-390.png` with `npm run shot`.
       `.scratch/shoot.sh` in the worktree has the click sequence.
    3. Run `npm run format` and `npm run check` once.
    4. Fast-forward `integration/15-collection-dialog`, then run
       `npm run status -- 15 resolved`.
    5. Merge into `main` from the main folder, then remove the worktree and the
       `proto/15-01` and `fix/15-review` branches.
- **Flaky test:** `releases-loading` failed once during 15/02 and passed on
  rerun. Mention it in the retro.

### Review fixes finished, 2026-12-25

All eight review findings are fixed and all seven checks passed. Two follow-ups
came from the final check run:

- The hidden formats label reads "Formats: CD, Vinyl/LP", so it doesn't
  collide with the Edition format checkboxes' labels.
- Release covers now mount only while the picker is open, so closing and
  reopening a picker loads its covers again. Release covers have no client-side
  cache yet; that belongs to a later image-caching epic.
