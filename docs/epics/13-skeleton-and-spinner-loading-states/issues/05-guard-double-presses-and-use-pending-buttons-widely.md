# 05: Guard double presses and use pending buttons widely

**Type:** implementation

**What to build:** A pending `Button` runs its action once, even when it is
pressed twice before React renders it as disabled, such as with a fast double
click or two quick Enter presses. Every remaining text button that starts an
asynchronous action uses the pending state. The conventions make that the
default and list the exceptions.

**Blocked by:** 01

**Status:** resolved

- [x] A synchronous guard in `Button` ignores a second press until the first
      has rendered, so the action runs once.
- [x] Browser test: two clicks in one task, and two quick Enter presses, each
      send exactly one request.
- [x] Every remaining text button that starts an asynchronous action uses
      `pending`; the skipped ones and the reasons are listed.
- [x] Conventions: text action buttons use the pending state by default, with
      the exceptions.
- [x] Demo-mode screenshots at desktop and mobile widths recorded in the
      Answer.

## Answer

**Guard.** `src/components/ui/button.tsx` now has `usePressGuard`. When a
button has `pending`, a press is ignored while the previous press is still
running. A press runs until the button has rendered: until `pending` ends if
the press made it pending, or until the next task if it did not. An ignored
press calls `preventDefault`, so a submit button's form is not submitted
again. `tests/edition-corrections-browser.test.ts` clicks Save name twice in
one task, before React can re-render, and checks that one rename request is
sent. Without the guard it sent two. The test also presses Enter twice in the
new Edition name field and checks that one Edition is made.

**Converted:** the search form's Search button. It is pending while a
first-page artist or album search runs, typed or submitted.

13/01 had already converted Save selections, Move Release, Make Edition and
move, Save name, Refresh artist and album results, Load more artists and
albums, Refresh discography, and Clear cached searches. These all get the
guard now.

**Skipped, with reasons:**

- **Icon-only buttons with no text label:** the Library and Wishlist
  add/remove icon buttons, and the toast dismiss button.
- **Buttons that only open or close a dialog or menu:** Close, Cancel, the
  metadata dialog's Close, and the menu triggers.
- **Navigation:** Reload page.
- **An instant local change:** Clear filters on the Library and Wishlist.
- **Menu items:** Undo move, Restore name, Delete Edition, Refresh album
  metadata and Refresh releases. Each one closes its menu, so its result shows
  as a toast or on the page. A running album refresh still shows the Spinner
  in its disabled item, from 13/01.
- **Retry buttons:** the Library, album, Releases, Editions, discography,
  eligibility, saved albums, artwork, Release artwork, and artist and album
  search Retry buttons. Each one brings its loading region back, as documented
  in 13/01.

**Conventions:** a new bullet in "Theme and components" in
`docs/conventions.md` says that text action buttons are a pending `Button` by
default, that a pending `Button` ignores early second presses, and lists the
exceptions.

**Screenshots** (demo mode, with the search requests held, outlined):

- `C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-05\13-05-final-search-pending-desktop.png`
- `C:\Users\krist\AppData\Local\Temp\claude\s\148578196531\scratchpad\13-05\13-05-final-search-pending-mobile.png`

Search was the only button this ticket converted, so there are no other
crops.
