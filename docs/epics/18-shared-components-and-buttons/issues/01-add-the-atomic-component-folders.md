# 01: Add the atomic component folders

**Type:** implementation

**What to build:** Shared components get atoms, molecules, organisms and templates folders; the shadcn ui components move into atoms and shadcn adds new ones there. The conventions describe the folders.

**Blocked by:** None

**Status:** resolved

- [x] shadcn generates into the atoms folder.
- [x] All imports updated; nothing else changes visually.
- [x] The conventions describe the four folders.

## Answer

`src/components/ui` moved to `src/components/atoms` (git mv; button, skeleton, spinner). Empty `molecules`, `organisms` and `templates` folders exist with `.gitkeep`. `components.json` `ui` alias is now `@/components/atoms`; all imports use `@/components/atoms/...`. The conventions' "Theme and components" section describes the four folders. No visual change; existing tests are the safety net.
