# 04: Store and show Packaging, disambiguation, barcode, labels, release events, status and data quality

**Type:** implementation

**What to build:** Release cards show Packaging and disambiguation where present, and metadata tables show the barcode, labels with catalog numbers, every release event (country and date), status and data quality, each with its provenance. Collector corrections to these details survive a refresh.

**Blocked by:** 03: Store and show discs, track counts and the tracklist fingerprint.

**Status:** ready-for-agent

- [ ] Store Packaging, disambiguation, barcode, labels with catalog numbers, release events, status and data quality as catalog values; do not store ASIN, language, script, aliases, disc IDs or cover-art flags.
- [ ] Add the columns to the baseline migration in place and update the generated schema snapshot.
- [ ] Cards show Packaging and disambiguation; metadata tables show every stored field with provenance; missing details show as unknown.
- [ ] Route tests cover a Release with all of these fields, a failed refresh keeping them, and a collector correction surviving a refresh.
- [ ] A browser test, or demo-mode visual review with screenshots recorded in the Answer, shows the new details on Release cards.
