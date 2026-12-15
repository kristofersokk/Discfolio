# 18: Preserve saved album eligibility evidence

**Type:** improvement

**Status:** needs-triage

Saved album metadata does not record whether the catalog has confirmed a
release group to be pseudo-release-only. A group can be saved through its
direct album URL even if it would be excluded from search. When that group is
absent from an artist browse response, or the catalog is unavailable, the
artist page has no persisted evidence with which to exclude it. Unknown status
must not be treated as proof of ineligibility.

Investigate preserving or recovering reliable eligibility evidence, including
existing saved albums and changed catalog data, without treating incomplete
release discovery as proof or blocking offline access.
