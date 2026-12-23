# 15: Collection dialog clarity

Status: ready-for-agent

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
