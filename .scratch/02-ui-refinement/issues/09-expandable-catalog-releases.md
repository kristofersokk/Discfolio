# 09: Make catalog Releases expandable

**What to build:** Keep long catalog Release lists available behind a clear expandable section without obscuring discovery progress or losing catalog maintenance controls.

**Blocked by:** 06: Focus Album identity and collection editing.

**Status:** resolved

- [x] Present catalog Releases in an accessible collapsible section rather than a modal, with access to every existing result and usable keyboard controls.
- [x] Preserve incremental discovery, completeness and progress indicators, retries, Release-to-Edition assignments, and correction controls.
- [x] Keep manual metadata refresh available without losing personal corrections; preserve meaningful errors and previously saved data if catalog access fails.
- [x] Exercise a multi-Release, multi-Edition Album through expansion, discovery, association, correction, refresh, and failure/retry workflows, including responsive and keyboard checks.

## Answer

Catalog Releases now appear in a native keyboard-accessible disclosure with a
saved-result count. Discovery, progress, errors, retries, metadata refresh, and
Release-to-Edition controls remain available. Browser coverage exercises
multi-page discovery, association and correction across Editions, refresh and
failure/retry behavior, keyboard expansion, and narrow-screen zoom.

Lint, formatting, type-check, tests, and production build pass. Medium review
found no outstanding findings.
