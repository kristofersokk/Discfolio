# 07: Check Markdown links

**Type:** implementation

**What to build:** A broken link in a tracked Markdown file fails a fast check. Nothing checks links today: in epic 34 two agents each wrote a throwaway checker, and removing `workflow.md` left five dead links in resolved epics. A quick scan on 2026-12-26 found 11 dead file links, all in resolved epics; it did not check anchors. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] `npm run links:check` fails on a relative link whose file does not exist and on a `#anchor` that no heading in its target has, naming the file, line and link.
- [ ] It covers every tracked Markdown file, ignores web addresses, code blocks and inline code, and makes no network requests.
- [ ] It is part of the quick level and a step in the CI workflow, and [Check levels](../../../conventions/implementer.md#check-levels) names it.
- [ ] Every link it finds today is repaired, in resolved epics too: changed to the target's new place, or to plain text when the target is gone. The `link` placeholder in the issue tracker's triage template no longer reads as a link.
- [ ] Tested through its exported functions with fixtures, including duplicate headings, headings with inline code and links to folders.
