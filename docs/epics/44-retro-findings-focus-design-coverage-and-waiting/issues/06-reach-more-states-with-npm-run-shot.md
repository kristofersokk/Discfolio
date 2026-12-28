# 06: Reach more states with npm run shot

**Type:** implementation

**What to build:** `npm run shot` takes pictures of states that need a failed request, another API answer or a key press, and accepts a path as `--url` in Git Bash. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] An option makes requests that match a pattern fail, for images as well as API calls.
- [ ] An option answers requests that match a pattern with a given status and a body from a file.
- [ ] An option presses a key, and keys and `--click` run in the order given.
- [ ] The options work in recipes, as the others do.
- [ ] `--url /albums/…` works in Git Bash without `MSYS_NO_PATHCONV=1`, and [Development](../../../development.md) no longer asks for it.
- [ ] The usage text and [Development](../../../development.md) describe the options.
