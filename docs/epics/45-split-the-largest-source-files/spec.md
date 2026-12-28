# 45: Split the largest source files

Status: ready-for-agent

## Problem Statement

Agents read large source files whole, which uses up context and usage limits. In the run that built epics 38, 39 and 40, 189 tool results were over 15,000 characters. Two source files that were read often are `src/app/albums/[id]/edition-selections.tsx` with 2,188 lines, nearly all of them in one component, and `src/catalog/musicbrainz.ts` with 1,298 lines.

## Solution

Split both files along the parts they already have, so that a change needs only the part it is about. Nothing changes for the user.

## User Stories

1. As an agent, I want each part of the Edition dialog and of the MusicBrainz client in a file of its own, so that I read only what my ticket is about.
2. As a developer, I want each file to have one clear purpose, so that I can find where a change goes.

## Implementation Decisions

- The epic waits for epics 41, 42, 43 and 46, which may change the same files.
- Behavior, look, wording and requests to MusicBrainz stay the same.
- Each ticket chooses its parts from the code as it is then. A part has a small interface of its own; a file is not cut only to reach a line count.
- The MusicBrainz request queue stays a single one for the whole process.

## Testing Decisions

- The existing tests pass without changes to what they assert. Only imports may change.

## Out of Scope

- Other large files, such as `src/app/globals.css` and the tests.
- A lint rule for file length.

## Further Notes

- Written from the retro on 2026-12-28 with the user's approval. The other findings are in [epic 44](../44-retro-findings-focus-design-coverage-and-waiting/spec.md).
