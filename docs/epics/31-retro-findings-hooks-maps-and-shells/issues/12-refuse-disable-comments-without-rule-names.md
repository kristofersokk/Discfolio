# 12: Refuse disable comments without rule names

**Type:** implementation

**What to build:** A lint disable comment that names no rule fails a fast check. A bare `/* oxlint-disable */` at the top of a file switches off every rule, including the project's own, and no lint rule can report it because it is switched off too. 34/03 found this gap. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] A fast check fails on `oxlint-disable`, `oxlint-disable-line` and `oxlint-disable-next-line` comments without a rule name, and on their `eslint-` forms, which Oxlint also reads, naming the file and line.
- [x] It covers every tracked file that Oxlint checks. A comment that names its rules passes, and so does one with a reason after `--`.
- [x] Any bare comment in the repository today is given its rule names.
- [x] It works when the bare comment is on the first line of the file; tested with fixtures.

## Answer

`npm run disables:check` (`scripts/disable-comments-check.mjs`), a fast check in the quick level and CI, fails on a disable comment that names no rule, with its file and line. It covers every tracked file Oxlint checks: JavaScript and TypeScript, and the script parts of `.vue`, `.svelte` and `.astro` files, of which the repository has none.

What Oxlint 1.98.0 reads as bare, found by experiment and matching its `disable_directives.rs`: `oxlint-` or `eslint-` followed by `disable`, `disable-line` or `disable-next-line`, then only spaces, line breaks and commas, then optionally a description after `--` (anywhere) or after a `-` with space on both sides. It does so in line, block and multi-line comments, and in JSX `{/* */}` comments. It does not in `/** */` comments, in other letter case, after other text, with a suffix or colon, or in strings and JSX text. A test runs Oxlint on the same fixtures, so an upgrade that changes this shows.

The check finds comments with the TypeScript 6 parser, already a development dependency, so fixtures in strings do not fail it. No comment in the repository was bare.
