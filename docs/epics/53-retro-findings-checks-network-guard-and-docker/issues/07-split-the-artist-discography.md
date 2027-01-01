# 07: Split the Artist page's discography

**Type:** implementation

**What to build:** Split `src/app/artists/[id]/discography.tsx` into components, hooks and plain functions with one purpose each, as [45/01](../../45-split-the-largest-source-files/issues/01-split-the-edition-selections-component.md) did for the Edition selections. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Loading and updating the discography, keeping its state for the way back from an Album, the description's lookup, and the list with its filter and sort are in separate files, or the Answer says why two of them belong together.
- [ ] A change to one of these parts can be made without reading the others whole.
- [ ] The existing tests pass with the same assertions, and the page looks and works as before at desktop and mobile widths, also on return from an Album.
- [ ] The Answer lists the new files with the purpose and line count of each.
