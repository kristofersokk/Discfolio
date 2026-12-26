# 05: Give Button a wrapping option

**Type:** design

**What to build:** The work of [18/14](../../18-shared-components-and-buttons/issues/14-give-button-a-wrapping-option.md). `src/app/search/search.tsx` (five places) and `src/app/artists/[id]/discography.tsx` paste `h-auto min-h-9 max-w-full min-w-0 whitespace-normal py-2` on a `Button`, a de facto wrapping size outside the shared component. Choose with the user in a design round how a Button wraps long text (an option such as `wrap`, or a size), add it to Button and the component gallery, and delete the pasted classes.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The user's approved design is recorded in the Answer, with screenshots at 1280 and 390 wide.
- [ ] The pasted overrides are gone from `search.tsx` and `discography.tsx`.
