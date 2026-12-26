# 02: Fail fast when the demo exits before it is ready

**Type:** implementation

**What to build:** The fix for [16/13](../../16-retro-findings-checks-and-design-rounds/issues/13-fail-fast-when-the-demo-exits-before-ready.md). `npm run shot` starts the demo through `scripts/start-detached.mjs`, which cannot report the demo's exit, so a demo that crashes on start leaves `shot` waiting the full 180 seconds. Make `shot` fail within seconds: notice that the demo record never appears while no demo process is running, or have the demo write a failure record.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A demo that exits during start makes `npm run shot` fail within seconds, naming the cause.
