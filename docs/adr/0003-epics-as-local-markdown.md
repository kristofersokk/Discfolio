# Epics as local Markdown, not GitHub Issues

Specs, maps and issues live as Markdown under `docs/epics/` rather than in the
repository's GitHub Issues. They are versioned with the code they describe, and
agents can read and update them as ordinary files without a tracker CLI or
network access. The trade-off is no hosted issue UI, notifications or
cross-references from pull requests. The workflow is described in
[the issue tracker guide](../agents/issue-tracker.md).
