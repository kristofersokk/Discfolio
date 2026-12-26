# 12: Refuse disable comments without rule names

**Type:** implementation

**What to build:** A lint disable comment that names no rule fails a fast check. A bare `/* oxlint-disable */` at the top of a file switches off every rule, including the project's own, and no lint rule can report it because it is switched off too. 34/03 found this gap. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A fast check fails on `oxlint-disable`, `oxlint-disable-line` and `oxlint-disable-next-line` comments without a rule name, and on their `eslint-` forms, which Oxlint also reads, naming the file and line.
- [ ] It covers every tracked file that Oxlint checks. A comment that names its rules passes, and so does one with a reason after `--`.
- [ ] Any bare comment in the repository today is given its rule names.
- [ ] It works when the bare comment is on the first line of the file; tested with fixtures.
