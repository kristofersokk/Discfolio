# Decisions

Record significant product or architectural decisions when their context and
trade-offs would be useful to remember. Architectural decisions are often
called architecture decision records (ADRs). Routine, easily reversible
implementation choices do not need a record.

## Workflow

1. Create a Markdown file named `0001-short-title.md`, incrementing the
   number for each new record. Do not reuse numbers.
2. Keep the record short and use the template below as a guide. Include
   alternatives and consequences when they help explain the decision.
3. Use `proposed` while a decision is open and `accepted` once made.
4. If a decision is reversed or replaced, preserve its rationale, mark it
   `superseded` or `deprecated`, and link to any replacement. Record the new
   decision separately.

Decisions can be made and committed directly during the prototype; an issue
or pull request is not required.

## Template

```markdown
# Short decision title

Status: proposed
Date: YYYY-MM-DD

## Context

What problem or constraint prompted this decision?

## Options

What alternatives were considered?

## Decision

What was chosen, and why?

## Consequences

What trade-offs or follow-up effects matter?

## Related

Links to relevant documents, decisions, or commits, if useful.
```

For background, see [Documenting Architecture Decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions)
and [MADR](https://adr.github.io/madr/).
