# 03: Demo record and screenshot command

**Type:** implementation

**What to build:** `npm run demo` writes `.scratch/demo.json` (URL and process ID) and `npm run demo -- --stop` stops that process tree; `npm run shot -- --url … --selector … --widths 1280,390 --out …` takes cropped screenshots outlined in red, reusing a running demo or starting one.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `.scratch/demo.json` is removed when the demo stops.
- [ ] `npm run shot` accepts several selectors and an optional outline selector, and writes one file per width.
- [ ] The design-round rule in the conventions points to `npm run shot`.
