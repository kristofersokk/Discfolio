# 08: Clean up Linux tests that were stopped by force

**Type:** implementation

**What to build:** A `test:linux` run that is stopped with its whole process tree (`taskkill /T /F`, as [Check levels](../../../conventions/implementer.md#check-levels) asks) leaves nothing behind in WSL. See the [spec](../spec.md).

**Blocked by:** None

**Status:** needs-triage

Found while building 02, on 2026-12-27. Both runs that were stopped this way left their `/tmp/discfolio-linux-…` folder in WSL. The first also left nine detached test processes running in it. [Tests on Linux from Windows](../../../development.md#tests-on-linux-from-windows) says that the copy and its processes are removed "also when the tests fail or the command is stopped". The cause was not looked into; the forced stop also ends `wsl.exe`, so the script in WSL may end before its clean-up. A later run could remove such leftovers instead.

- [ ] After a forced stop of a run, its folder and processes in WSL are gone, or the next run removes them.
- [ ] A folder of a run that is still going is never removed.
