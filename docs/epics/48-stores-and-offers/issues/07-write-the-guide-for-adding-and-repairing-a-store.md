# 07: Write the guide for adding and repairing a Store

**Type:** implementation

**What to build:** A project skill with which a coding agent adds a Store or repairs a broken one, and a notes file per Store. Muziker and hhv are added as link-only Stores with it. See the [spec](../spec.md).

**Blocked by:** 02, 03, 06

**Status:** ready-for-agent

- [ ] The guide has one procedure for both cases: check `robots.txt` and the terms of use, look for an API or embedded data before selectors, save cut-down samples, write or fix the definition, run the tests, try and check it against the real Store, and update the notes.
- [ ] It says when to stop: a Store that forbids or refuses automated access becomes link-only. It sets a limit on requests while exploring.
- [ ] It says what belongs in the engine instead of a definition, and that this is a ticket of its own.
- [ ] Each Store has notes: how its website behaves, what its words for Availability mean, where its shipping prices are, what was tried, and when it was last checked. The facts in the spec's Further Notes are moved there.
- [ ] The terms of use of the three Stores are read, and what they say about automated access is in the notes. If one forbids it, the user is told and the Store becomes link-only.
- [ ] Muziker and hhv have a working link to a search for an artist and title, and a test that they are never requested.
- [ ] The guide is tried by following it to repair a definition that was broken on purpose, and what was unclear is fixed.
- [ ] The architecture, vision and roadmap pages no longer call the source of prices an open question, and the code conventions say how Stores are requested.
