# 14: The standalone output has the whole project

**Type:** follow-up

Found while building [13](./13-the-docker-image-has-no-font-license.md), and older than it. `next build` warns "Dynamic filesystem access causes tracing of the whole project" at `getConfigDirectory` in `src/db/config.ts`, which resolves the folder that `DISCFOLIO_CONFIG_DIR` names. The standalone output, and with it the Docker image, therefore also has `docs/`, `tests/`, `src/` and the rest of the repository. The app does not need them. `/*turbopackIgnore: true*/` in that call is what the warning suggests; not tried.

The [Dockerfile](../../../../Dockerfile) copies `migrations`, `src/db` and the start script by itself, so they should stay without the trace.

**Blocked by:** None

**Status:** needs-triage

- [ ] `next build` gives no such warning, and the standalone output has only what the app needs.
- [ ] `npm run test:standalone` passes and the Docker image starts.
