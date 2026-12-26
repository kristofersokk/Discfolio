# 04: Print short extracts of failing checks

**Type:** implementation

**What to build:** A failing check prints only enough to start on the problem. Today the runner limits the number of lines but not their length, and in epic 29 leftover build folders made format and lint print about 110 long lines into the coordinator's context. It prints fewer lines, cuts long ones, and says how many are left out and in which log. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A failing check prints at most 20 lines of at most 200 characters each, then the number left out and the log's path.
- [ ] For a failing test run, the names of the failing tests come before other lines, so that the limit does not hide them.
- [ ] The log keeps the whole output.
- [ ] Tested through the check runner's exported functions.
