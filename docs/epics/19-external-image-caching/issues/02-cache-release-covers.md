# 02: Cache Release covers

**Type:** implementation

**What to build:** Release covers use content-hashed URLs cached for a week and the shared cache, and the Releases list keeps its rows across format changes, so switching formats, filtering, sorting, collapsing a group or reopening an exact Release picker shows covers without reloading them.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A browser test sees no new cover requests when switching formats or reopening a picker.
- [ ] Route tests cover caching headers and stale hashes.
- [ ] A refreshed cover replaces the old one.
