# 05: Clarify Release cards and region filtering

**Type:** implementation

**What to build:** Make Release cards concise and accurate about vinyl size/count, Edition group classification, regions, Formats, Packaging, Discogs notes, and source descriptions.

**Blocked by:** 01: Show metadata provenance and conflicts.

**Status:** resolved

- [x] Show a physical vinyl count once after its size, such as `12-inch vinyl (2LP)`, only when source data identifies the LP count.
- [x] Display known Album-group classification directly after Format without a scope label, without duplicating identical classifications.
- [x] Show `XE` as Europe and `XW` as Worldwide while retaining original codes and filtering by either name or code.
- [x] Preserve unknown region codes visibly without guessing.
- [x] Keep Format and Packaging distinct from Edition names, preserve original source format descriptions, and show expandable Release notes.
- [x] Suggest meaningful Edition descriptors from source format text without automatically creating or assigning an Edition.
- [x] Add browser and integration coverage for accurate and missing vinyl counts, regions, filtering, classifications, source text, and expandable notes.

## Answer

Release cards preserve source format descriptions and provenance, show Packaging
separately from non-binding Edition suggestions, and expand long notes as plain
text. Discogs attribution and source links appear only when Discogs metadata is
present. Vinyl summaries retain explicitly identified multi-LP counts.

Verification: Release discovery, presentation, migration, and browser tests;
changed-file lint/format checks, typecheck, and production build. Discogs source
display is covered with controlled data; provider discovery remains in Ticket 06.

The full suite is 98/99; its remaining failure is the Album artwork
view-transition browser test. Repository-wide lint and format checks also flag
files outside this ticket's diff.
