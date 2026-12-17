# 05: Clarify Release cards and region filtering

**Type:** implementation

**What to build:** Make Release cards concise and accurate about vinyl size/count, Edition group classification, regions, Formats, Packaging, Discogs notes, and source descriptions.

**Blocked by:** 01: Show metadata provenance and conflicts.

**Status:** ready-for-agent

- [ ] Show a physical vinyl count once after its size, such as `12-inch vinyl (2LP)`, only when source data identifies the LP count.
- [ ] Display known Album-group classification directly after Format without a scope label, without duplicating identical classifications.
- [ ] Show `XE` as Europe and `XW` as Worldwide while retaining original codes and filtering by either name or code.
- [ ] Preserve unknown region codes visibly without guessing.
- [ ] Keep Format and Packaging distinct from Edition names, preserve original source format descriptions, and show expandable Release notes.
- [ ] Suggest meaningful Edition descriptors from source format text without automatically creating or assigning an Edition.
- [ ] Add browser and integration coverage for accurate and missing vinyl counts, regions, filtering, classifications, source text, and expandable notes.

