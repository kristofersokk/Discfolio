# 04: Triage Copies of Discogs-only Releases that had no Format

**Type:** follow-up

**What to investigate:** Migration 017 keeps Copies of Discogs-only Releases
as Copies of an Edition and Format. A Copy whose Format is known nowhere
(Release formats, corrected formats or stored Discogs formats) is removed,
because a Copy without a Release must have a Format. Decide whether that loss
is acceptable or whether Copies with an unknown Format should be supported.

**Blocked by:** None.

**Status:** wontfix

## Findings to triage

- The old Discogs save route stored Releases with `formats: []` and never
  stored Discogs details, so most Copies of Discogs-only Releases have no
  Format evidence and are removed by the migration.
- Keeping them needs the `copies` check `release_id is not null or format is
  not null` relaxed (a table rebuild), `listEditionSelections` and
  `saveEditionSelections` in `src/library/selections.ts` to accept a null
  Format, and an Edition picker that keeps such a Copy when it saves.
- Spec 09 recreates existing local databases, which may make this moot.

## Comments

- Decision (user): migration 017 keeps removing Copies of Discogs-only
  Releases that have no Format evidence; Copies with an unknown Format are
  not supported. Spec 09 squashes the migrations and recreates the dev and
  demo databases from scratch, so migration 017 and its Discogs handling are
  temporary. Nothing else is open: migration 017 now also recomputes the
  displayed Album and Release columns and catalog Formats that held a
  Discogs value (see 02's Answer). Status set to `wontfix`.
