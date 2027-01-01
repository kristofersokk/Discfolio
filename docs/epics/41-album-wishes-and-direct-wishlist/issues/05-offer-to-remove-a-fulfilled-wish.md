# 05: Offer to remove a fulfilled wish

**Type:** implementation

**What to build:** After a Copy is added, the success toast offers to remove the Album wish and the Edition wish that the Copy fulfils. Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01, 04

**Status:** resolved

- [x] The button appears after adding from a Release row and from the Library dialog, when an Album wish or the wish for the Copy's Edition names one of its Formats or any Format. A wish for other Formats or another Edition brings no button.
- [x] Pressing it removes only the wishes that fit, and the hearts, hints and counts follow. If it fails, the wishes stay and the error is shown.
- [x] Without a press the wishes stay.
- [x] The toast stays while it is pointed at or holds the focus, and its button can be reached by keyboard.
- [x] The user guide mentions the offer.

## Answer

The answer to a change that adds Copies now has `fulfilled`: the new Copies that
fulfil wishes, and these wishes. The toast names them, as approved in
[01](./01-choose-the-wish-popover-hints-and-confirmation.md). Its button sends
both lists to `DELETE /api/albums/<id>/wish`. The server checks again and removes
only the named wishes that one of those Copies still fulfils. `notify` takes an
offer as its third argument, for any toast with a button.

- One wish: [1280 wide](../screenshots/41-05/toast-one-wish-1280.png), [390 wide](../screenshots/41-05/toast-one-wish-390.png)
- Both wishes: [1280 wide](../screenshots/41-05/toast-two-wishes-1280.png), [390 wide](../screenshots/41-05/toast-two-wishes-390.png)
- Longest text (its answer was made up): [1280 wide](../screenshots/41-05/toast-longest-1280.png), [390 wide](../screenshots/41-05/toast-longest-390.png)
- Removing: [1280 wide](../screenshots/41-05/toast-pending-1280.png), [390 wide](../screenshots/41-05/toast-pending-390.png)
- Failed (its answer was made up): [1280 wide](../screenshots/41-05/toast-failed-1280.png), [390 wide](../screenshots/41-05/toast-failed-390.png)
- Removed: [1280 wide](../screenshots/41-05/removed-1280.png), [390 wide](../screenshots/41-05/removed-390.png)

### Settled here

- **Keyboard:** F6 goes to the button and back. The toasts are last in the tab
  order, too far to reach by Tab in 12 seconds. Only the user guide and a text for
  screen readers say so; nothing visible does, as the design has no hint. The user
  confirmed on 2027-01-01 that the toast gets no visible hint and stays as built.
- **Focus:** after the press, and when a toast that has the focus is dismissed, it
  goes back to where it was before it came to the toasts. After "Dismiss" another
  toast still comes first. The toast never goes by itself while it has the focus.
- **Pending and errors:** the button shows the Spinner. A failure shows above it in
  the toast, which then stays for its whole 12 seconds again.
- **From the Library dialog** the first line stays "Library selections saved.", as
  a save can also remove Copies. Several Copies give one toast, which can name
  more than two wishes.
- **Changed in another tab:** a wish that no longer fits stays, and a toast says
  "… kept on Wishlist, as no new Copy fulfils it now." A wish that was removed and
  added again also stays.
- **Leaving the Album page** takes the offer away, because other pages would not
  show what its button changes. The heart can still remove the wish.
- **No offer** comes when the Release was in the Library already, when its entries
  are moved from another Album, or when the answer to a save was lost.
- **No known Format:** such a Release fulfils only wishes for any Format.

### Tests

Seen failing, each with the behaviour taken out:

- `release-row-changes`: the nine new tests, before the code ("Cannot read
  properties of undefined (reading 'wishes')", or `undefined` for `null`). Then
  with Formats or the Edition ignored, Copies counted that were there before,
  unnamed wishes removed too, and named ones removed unchecked.
- `fulfilled-wish-browser`, by keyboard: no F6; no error shown.
- `fulfilled-wish-browser`, 12 seconds: 6 seconds; no hold by the pointer or by the
  focus; an offer that joins a toast with the same message; the focus given to
  another toast; an offer that stays after the page is left.

Not seen failing: the Library dialog's case in `fulfilled-wish-browser`, and the
bodies refused with 400 after the code was there. No test was removed or weakened.

**Changed after the review of the epic**

- While the Library dialog is open, presses go through the toast to what it covers,
  except on its two buttons, and only these keep it there when pointed at.
- After a press the focus could go to a wish popover that was fading out, and was
  lost with it. Such a popover is skipped now.
- The button has the room of any small button beside its Spinner and label: 12 px,
  not 3. It is about 20 px wider for that, pending or not. The pictures of the
  pending toast are new; the other ones show the button as it was before.
- That a press waits for another change has a test now, in
  `overlapping-changes-browser`.

Seen failing, in `fulfilled-wish-browser`: "an open Library dialog can be used
through the offer…" (a press met the toast), and "the focus does not go to a wish
popover that is closing…" (3 px of room, and then the focus in the popover).

Changed: "the offer stays for 12 seconds…" counted the offers right after the
Wishlist page showed, and failed at times because the offer goes a moment later. It
now waits for that, with the page's clock standing still.
