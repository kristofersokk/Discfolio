# 05: Offer to remove a fulfilled wish

**Type:** implementation

**What to build:** After a Copy is added, the success toast offers to remove the Album wish and the Edition wish that the Copy fulfils. Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01, 04

**Status:** ready-for-agent

- [ ] The button appears after adding from a Release row and from the Library dialog, when an Album wish or the wish for the Copy's Edition names one of its Formats or any Format. A wish for other Formats or another Edition brings no button.
- [ ] Pressing it removes only the wishes that fit, and the hearts, hints and counts follow. If it fails, the wishes stay and the error is shown.
- [ ] Without a press the wishes stay.
- [ ] The toast stays while it is pointed at or holds the focus, and its button can be reached by keyboard.
- [ ] The user guide mentions the offer.
