# 09: Keep the focus when a dialog save fails

**Type:** follow-up

Found while building [02](./02-refuse-a-save-from-an-outdated-edition-dialog.md), and there before it. Pressing Save selections in the Library or Wishlist dialog with the keyboard disables the button while it saves, so the browser moves the focus to the page. When the save then fails, for any reason, the dialog stays open but nothing in it has the focus; the next Tab goes to Close, past the alert and Save. Confirmed in the demo with a 503 answer.

Every pending `Button` in a dialog that stays open may do the same.

**Blocked by:** None

**Status:** needs-triage

- [ ] After a failed save the focus is on Save selections again, unless the collector moved it.
