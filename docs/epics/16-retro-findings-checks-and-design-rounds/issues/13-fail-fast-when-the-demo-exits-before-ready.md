# 13: Fail fast when the demo exits before it is ready

**Type:** implementation

**What to build:** Found in [09](./09-return-from-shot-when-it-starts-the-demo.md): `npm run shot` starts the demo through `scripts/start-detached.mjs`, which cannot report the demo's exit, so a demo that crashes on start leaves `shot` waiting the full 180 seconds before it fails. Make `shot` fail sooner, for example by noticing that the demo's record never appears while no demo process is running, or by having the demo write a failure record.

**Blocked by:** None

**Status:** resolved

- [ ] A demo that exits during start makes `npm run shot` fail within seconds, naming the cause.

## Comments

- 2026-12-26: Decided in the follow-up triage; replaced by [26/02](../../26-tooling-and-test-hardening/issues/02-fail-fast-when-the-demo-exits-before-ready.md). Resolved at triage.
