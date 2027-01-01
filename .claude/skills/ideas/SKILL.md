---
name: ideas
description: Put down raw ideas in docs/ideas.md for a later grilling session, and commit them.
argument-hint: '[the ideas, in any form]'
disable-model-invocation: true
---

Captures ideas so that the user can get back to what they were doing. This is
a quick note, not a discussion: write down what the user said, and leave the
questions, research and solutions to the grilling session. What happens to an
idea later is in
[Ideas](../../../docs/conventions/planner.md#ideas).

Work on `docs/ideas.md` in the main folder, the first one `git worktree list`
prints, even when this session runs in a worktree.

## Steps

1. **Collect** the ideas from the arguments. Without arguments, take the ideas
   the user raised in this conversation that no epic or ticket covers, and what
   the user typed into the file by hand (`git diff -- docs/ideas.md`). When
   there is neither, ask for the idea.
2. **Write** each idea in the [structure](#structure) below. Done when every
   idea is under a heading of its own.
3. **Commit** only that file, with no epic number in the subject:
   `git commit -m "Ideas: <titles>" -- docs/ideas.md`. When Git or a hook
   refuses, such as during another session's merge, leave the file uncommitted
   and tell the user why.
4. **Report** the titles in one line.

## Structure

```markdown
## Sort the wishlist by price

I never know which one to buy first. Maybe cheapest first, or the biggest drop
since I added it? Not sure it belongs on the same menu as the other sorts.

Seen in: Wishlist page, while testing 41/02
```

- **Heading**: a few words that name the idea, so that a list of headings is
  enough to choose from.
- **Body**: the user's own words, with typos fixed. Keep the reason, the
  doubts and the alternatives, which are what a grilling starts from. A heading
  alone is enough for an idea that needs no more.
- **`Seen in:`**: the page, file, epic or ticket it came from. Only when the
  user said it or the conversation shows it.

New ideas go at the end. Split a message that holds several unrelated ideas.
Add to the existing entry when the idea is already there.
