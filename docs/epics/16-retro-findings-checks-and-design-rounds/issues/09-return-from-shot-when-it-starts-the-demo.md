# 09: Return from the shot command when it starts the demo

**Type:** implementation

**What to build:** When `npm run shot` finds no running demo, it starts one in the background, takes its screenshots and then never returns, although the files are written. The command returns as soon as its screenshots are written, and the demo keeps running for later shots.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Run with no demo running, the command writes its screenshots and exits with code 0.
- [ ] The demo it started stays up and the next shot reuses it.
- [ ] Covered by a test or a scripted check that fails if the command hangs.
