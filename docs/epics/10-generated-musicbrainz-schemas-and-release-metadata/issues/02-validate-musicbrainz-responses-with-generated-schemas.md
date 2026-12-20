# 02: Validate MusicBrainz responses with the generated schemas

**Type:** implementation

**What to build:** The MusicBrainz client validates every response with the generated schemas instead of hand-written field checks. Each request declares its `inc` list side by side with a schema narrowed from the generated one that makes the matching fields required, so a forgotten include fails loudly. Behaviour seen through the routes is unchanged.

**Blocked by:** 01: Generate Zod schemas from the MusicBrainz OpenAPI files.

**Status:** ready-for-agent

- [ ] Replace the hand-written field checks with the generated schemas; client return types stay domain-shaped and callers never receive raw MusicBrainz objects.
- [ ] Each request function defines its `inc` value and narrowed schema together.
- [ ] Unknown keys are ignored; an invalid optional field becomes unknown and is logged; a missing field the narrowed schema requires is an error for that response.
- [ ] Existing route tests with the fake MusicBrainz server pass unchanged; new tests cover an extra unknown field, an invalid optional field and a missing required included field.
