# 07: Check Markdown links

**Type:** implementation

**What to build:** A broken link in a tracked Markdown file fails a fast check. Nothing checks links today: in epic 34 two agents each wrote a throwaway checker, and removing `workflow.md` left five dead links in resolved epics. A quick scan on 2026-12-26 found 11 dead file links, all in resolved epics; it did not check anchors. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] `npm run links:check` fails on a relative link whose file does not exist and on a `#anchor` that no heading in its target has, naming the file, line and link.
- [x] It covers every tracked Markdown file, ignores web addresses, code blocks and inline code, and makes no network requests.
- [x] It is part of the quick level and a step in the CI workflow, and [Check levels](../../../conventions/implementer.md#check-levels) names it.
- [x] Every link it finds today is repaired, in resolved epics too: changed to the target's new place, or to plain text when the target is gone. The `link` placeholder in the issue tracker's triage template no longer reads as a link.
- [x] Tested through its exported functions with fixtures, including duplicate headings, headings with inline code and links to folders.

## Answer

`npm run links:check` ([script](../../../../scripts/links-check.mjs), [tests](../../../../tests/links-check.test.ts)) is a fast check and a CI step.

- A file must exist with the same upper and lower case, as on Linux, where CI runs. A leading `/` starts at the repository root.
- Anchors follow GitHub's heading slugs, duplicate suffixes included. A link to a folder with an anchor is checked against the folder's `README.md`; on other non-Markdown files only line anchors (`#L3-L9`) pass. HTML `id` anchors are not read.
- Reference definitions, titles and angle brackets are read. The repository uses none of them today, apart from footnotes.
- Repairs: links to the removed reset and Discogs documents became plain text; the renamed artwork test and the split `workflow.md` sections got new targets.
