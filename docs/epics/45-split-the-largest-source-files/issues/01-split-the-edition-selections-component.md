# 01: Split the Edition selections component

**Type:** implementation

**What to build:** Split `src/app/albums/[id]/edition-selections.tsx` into components, hooks and plain functions with one purpose each. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The state and saving of the dialog, its rows and its plain functions are in separate files, and `EditionSelections` puts them together.
- [ ] A change to one of these parts can be made without reading the others whole.
- [ ] The existing tests pass with the same assertions, and the dialog looks and works as before at desktop and mobile widths.
- [ ] The Answer lists the new files with the purpose and line count of each.
