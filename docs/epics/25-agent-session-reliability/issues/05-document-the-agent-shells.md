# 05: Document the agent shells

**Type:** implementation

**What to build:** Add a short section to `docs/development.md`: agent sessions here run commands through both Git Bash and PowerShell, so a hook or script that reads command text handles both shells' syntax and both path forms (`/c/Users/...` and `C:\Users\...`). Point to it from the conventions where hooks are described. The branch guard missed both in 16/03.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `docs/development.md` has the section and the conventions point to it.
