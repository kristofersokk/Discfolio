# 02: Check windowsHide on spawns

**Type:** implementation

**What to build:** A check in `npm run check` fails when a `spawn`, `spawnSync`, `execFile`, `execFileSync` or `fork` call in `scripts/` or `tests/` lacks `windowsHide: true`, naming the file and line. Includes the fixes from [14/05](../../14-agent-workflow-and-checks/issues/05-hide-console-windows-for-the-remaining-spawns.md); resolve 14/05 with this ticket.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The check passes on the repo and fails on a fixture without the option.
- [ ] 14/05 is resolved.
