# 08: Focus released-Format evidence editing

**What to build:** Let collectors inspect and maintain released-Format evidence when needed without confusing it with owned or desired Formats.

**Blocked by:** 06: Focus Album identity and collection editing.

**Status:** resolved

- [x] Make existing released-Format evidence and its editing controls available on demand in a focused, accessible contained workflow, preserving existing evidence semantics and saved data.
- [x] Protect unsaved edits and provide accessible naming, keyboard operation, initial focus, focus containment and restoration, validation, save progress, and visible errors and retries.
- [x] Verify through browser workflows that evidence can be viewed, edited, saved, and cancelled without silently changing Library ownership or Wishlist preferences, including server failure and offline saved-data cases.

## Answer

Released-Format evidence is summarized beside the Album and editable in a
focused dialog for both standard and named Editions. The workflow preserves
owned and desired Formats, protects unsaved changes, restores focus, and exposes
validation, save progress, and retryable errors.

The isolated browser workflow covers keyboard/focus behavior, phone-width
200%-zoom layout, cancelled and saved edits, independence from Library and
Wishlist choices, server failures, retry, and offline saved data. The medium
code review found no issues.

Checks passed: `npm test -- --test-concurrency=1` (40 tests), `npm run lint`,
`npm run format:check`, `npm run typecheck`, and `npm run build`.
