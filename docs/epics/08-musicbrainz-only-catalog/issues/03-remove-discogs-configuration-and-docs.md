# 03: Remove Discogs configuration and documentation

**Type:** implementation

**What to build:** The app starts and works with no Discogs credentials or configuration, and the current documentation describes a MusicBrainz-only product. Discogs research and the Discogs API integration reference are deleted. Earlier epics and their issues are left untouched.

**Blocked by:** 02: Keep Discogs-only Copies and wishes as Edition and Format, and drop stored Discogs data.

**Status:** ready-for-agent

- [ ] Remove Discogs environment variables from configuration loading, Docker files and environment documentation.
- [ ] Delete the Discogs research documents and the Discogs API integration reference.
- [ ] Remove Discogs from the architecture, API, database, deployment, roadmap and user-guide docs.
- [ ] A search of code, configuration, scripts, tests and docs outside `docs/epics/` and ADR 0004 finds no mention of Discogs; record the command in the Answer.
- [ ] Every CI check passes.
