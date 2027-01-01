# 06: Build only what the app needs

**Type:** implementation

**What to build:** The fix for [44/14](../../44-retro-findings-focus-design-coverage-and-waiting/issues/14-the-standalone-output-has-the-whole-project.md). `next build` traces the whole project because of `getConfigDirectory` in `src/db/config.ts`, so the standalone output, and with it the Docker image, holds `docs/`, `tests/`, `src/` and the rest. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `next build` no longer warns that it traces the whole project, and the standalone output has only what the app needs. The Answer names its size before and after.
- [ ] `npm run test:standalone` fails when the output holds `docs/` or `tests/`, and passes.
- [ ] The output still has the font's license text, the migrations and what the start script needs, and a start with `DISCFOLIO_CONFIG_DIR` set and one without it both work.
- [ ] The Docker image builds and starts, or the Answer says that this could not be tried.
