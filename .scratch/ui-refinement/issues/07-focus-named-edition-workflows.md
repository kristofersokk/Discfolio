# 07: Focus named Edition workflows

**What to build:** Let collectors create and edit named Editions through focused workflows without losing existing collection or Format behavior.

**Blocked by:** 06: Focus Album identity and collection editing.

**Status:** resolved

- [x] Provide clear access to creating and editing named Editions without displaying every editing form at once, while preserving existing Edition names, Library ownership, Wishlist preferences, and Format semantics.
- [x] Use accessible, unsaved-change-protected contained workflows with appropriate focus, keyboard operation, validation, save progress, and visible server errors and retries.
- [x] Preserve existing removal confirmations and final saved-data warnings; changes to Library and Wishlist must remain independent and reflected in navigation counts when present.
- [x] Exercise create, edit, cancel, validation and server failures, destructive warnings, focus restoration, multiple Editions, and saved-data use without catalog access through browser workflows.

## Answer

Named Editions now have concise Library/Wishlist summaries and focused create/edit
dialogs. The dialogs preserve independent collection preferences and Format
semantics, guard unsaved changes, manage focus and keyboard operation, and
provide validation, progress, retryable errors, removal confirmations, and
final saved-data warnings. Browser coverage exercises the acceptance flows
offline and without catalog access.

Medium review found no outstanding findings. Validation passed:
`node --test tests/browser.test.ts` (19 tests), `npm test` (40 tests),
`npm run build`, `npm run lint`, `npm run typecheck`, and
`npm run format:check`.
