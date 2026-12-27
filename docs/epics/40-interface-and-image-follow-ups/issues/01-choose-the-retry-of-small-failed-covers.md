# 01: Choose the retry of small failed covers

**Type:** design

**What to build:** The design for [23/07](../../23-ui-follow-ups/issues/07-fit-the-retry-in-small-failed-covers.md). Choose with the user what a failed cover shows where its square is too small for the message and button: the collection dialog's exact Releases (64px, 48px on phones), an Edition card's cover on phones (72px) and Release rows on phones (100px). Start from an icon-only Retry. Hold the round together with 39/01. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] Two candidates are shown as real screenshots at each of these sizes.
- [x] The choice, and from which size it applies, is recorded in the Answer, and the prototypes are deleted.

## Answer

Chosen with the user on 2026-12-27, after one round: candidate B on the
[sheet](../screenshots/40-01/1-failed-cover-retry.png).

- A failed cover of up to 104 px is one button that fills the whole cover: the
  shared red error mark above the word "Retry", with no other visible message.
- The limit was 100 px at first. The sheet did not show the Release row's 104 px
  cover on desktop, whose button stuck out; the user added it on 2026-12-27, in
  [40/02](./02-fit-the-retry-in-small-failed-covers.md).
- A larger cover keeps today's message and "Retry artwork" button.
- The button looks as Retry does today: `filled` in the collection dialog and
  the Edition card, `outline` in the Release row.
- Turned down: A, a small icon-only Retry, which does not show that something
  failed.

The prototype was injected into the demo page and is not in the code.
