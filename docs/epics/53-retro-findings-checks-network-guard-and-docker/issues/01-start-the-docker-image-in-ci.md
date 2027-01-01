# 01: Start the Docker image in CI

**Type:** implementation

**What to build:** A job in `.github/workflows/ci.yml` that builds the image from the `Dockerfile`, starts it with an empty `/config`, and checks that the app answers. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The job fails when the build fails, when the container ends, or when the start page does not answer with 200 within a minute. It then prints the container's log.
- [ ] It also requests `/api/library` and a stylesheet that the start page names.
- [ ] It runs beside the existing job and does not delay or repeat it.
- [ ] The same steps pass locally, if Docker is running; otherwise the Answer says that they were not tried. An image built without `@mikro-orm/sqlite` in the output makes them fail.
- [ ] `docs/deployment.md` or `docs/development.md` says what CI checks of the image.
