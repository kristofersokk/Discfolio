# 18: Shared components and buttons — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 01: shadcn components live in `src/components/atoms` (was `ui`); `molecules`, `organisms` and `templates` exist empty ([01](./issues/01-add-the-atomic-component-folders.md)).
- 02 is the design round (resolved; its Answer holds the palette, the actions and the Button variants) and can run beside 01. 09 applies the custom-only colour palette and comes before 03, so Button builds on the new tokens. 05, 06 and 07 migrate call sites after 03; 06 waits for 05 because both touch the Album page, and 07 can run beside them; 08 waits for all three.
- 03: Button has variants primary/secondary/tertiary/outline/ghost/destructive/link, sizes sm/md/lg/icon-sm/icon/icon-lg, leading/trailing icons, `href` link form, and requires an accessible name for icon sizes ([03](./issues/03-extend-the-shared-button.md)).
- 04: the gallery is `/gallery` (dev and demo mode, not found in production), linked from the demo page; shot recipe `component-gallery` ([04](./issues/04-add-the-component-gallery.md)).
- 09: the theme holds only the 18/02 tokens, Tailwind's default palette is off, `brand` became `tertiary` and the `library` tokens `secondary` ([09](./issues/09-custom-colour-palette-only.md)).
- 05: `CollectionAction` (`src/components/molecules`) is the one Library and Wishlist action; phone Release rows have icon-only buttons instead of marks ([05](./issues/05-use-the-shared-collection-actions.md)).
- 06: the Album page uses `Button` everywhere (Retry, Reload, Close and Cancel are `outline`; ⋯ triggers `ghost`), enforced by the 08 lint rule (its source test was folded into the rule in the review fixes) ([06](./issues/06-move-album-page-buttons-to-button.md)).
- 07: Search, Artist, Library, toasts and the artwork retry use `Button` (Back = outline link, Retry = outline or link); lint guards it (see 08), and the global `.button` and `.secondary-button` CSS is gone ([07](./issues/07-move-remaining-buttons-to-button.md)).
- 08: `discfolio/no-raw-buttons` (Oxlint JS plugin in `scripts/lint/`) fails `npm run lint` on a raw `<button>`, a `button`, `secondary-button` or `toast-dismiss` class (also inside `cn`/`clsx`/`cva`), the Base UI button, or a Base UI `*.Trigger`/`*.Close` without `render` outside `src/components/`; tested in `tests/no-raw-buttons-lint.test.ts` ([08](./issues/08-forbid-raw-buttons-in-lint.md)).
- Review fixes (non-visual): a disabled link Button keeps its name and attributes with `role='link'`, and its dead focus utilities are gone (the global 3px/3px ring applies) (d6fd7ce); the gallery is gated on `NODE_ENV` alone (89fee43); the lint rule also covers `cn`/`clsx`/`cva`, the Base UI button and Base UI triggers without `render`, replacing `tests/album-page-buttons.test.ts` (430229c; rest in [12](./issues/12-lint-the-remaining-raw-button-forms.md)); the on Album hero actions are named "In Library: remove Album" / "On Wishlist: remove Album" and no collection action is a toggle, resolving [11](./issues/11-match-collection-action-names-to-their-labels.md) (1d1d478); the `inherit` size stays because removing it changes the heading toggle, documented in the Button (68db865); the phone menu items' docstring is fixed and their duplication is [13](./issues/13-decide-on-the-duplicate-phone-release-actions.md) (3fd85ba); 05, 06 and 08's criteria are ticked where met and annotated where not.
- Review fixes (visual), the user's choices from the side-by-side sheets: H1 and L4 = A: an owned action that goes pending stays solid secondary green with a spinner in the secondary foreground, and the Album hero and Edition card actions show that pending state while a removal runs (the other actions stay disabled at 40%); M4 = B: no new colour, the toast error stripe is 0.55rem, an invalid input has a 2px border, and a white "!" on a destructive disc (`ErrorMark`) marks the toast, the input and the dialog's error message; M5 = A: the unlayered global overrides of Button (the round ⋯ trigger, the heading toggle's size, weight and radius, the compact Retry buttons) are deleted, so Button's approved variants and sizes show; the pasted `h-auto min-h-9 … whitespace-normal` classes in `search.tsx` and `discography.tsx` stay because Button cannot replace them without a visual change, filed as [14](./issues/14-give-button-a-wrapping-option.md); L6 = B: the collection dialog's format and exact-Release checkboxes are drawn like the Edition switch (secondary green fill, dark `#04210f` tick, `#6b7d71` border), and the Move dialog's radios are unchanged. Built sheets: `screenshots/18-review/built-*.png`.

## Issue order

| Ticket                                                                                                            | Blocked by | Status   |
| ----------------------------------------------------------------------------------------------------------------- | ---------- | -------- |
| [01: Add the atomic component folders](./issues/01-add-the-atomic-component-folders.md)                           | None       | resolved |
| [02: Design the collection actions and buttons](./issues/02-design-the-collection-actions-and-buttons.md)         | None       | resolved |
| [03: Extend the shared Button](./issues/03-extend-the-shared-button.md)                                           | 01, 02, 09 | resolved |
| [04: Add the component gallery](./issues/04-add-the-component-gallery.md)                                         | 03         | resolved |
| [05: Use the shared collection actions](./issues/05-use-the-shared-collection-actions.md)                         | 03         | resolved |
| [06: Move the Album page buttons to Button](./issues/06-move-album-page-buttons-to-button.md)                     | 03, 05     | resolved |
| [07: Move the remaining buttons to Button](./issues/07-move-remaining-buttons-to-button.md)                       | 03         | resolved |
| [08: Forbid raw buttons in lint](./issues/08-forbid-raw-buttons-in-lint.md)                                       | 05, 06, 07 | resolved |
| [09: Custom colour palette only](./issues/09-custom-colour-palette-only.md)                                       | 02         | resolved |
| [10: Unit test the Button press guard](./issues/10-unit-test-the-button-press-guard.md)                           | 03         | wontfix  |
| [11: Match collection action names to their labels](./issues/11-match-collection-action-names-to-their-labels.md) | 05         | resolved |
| [12: Lint the remaining raw button forms](./issues/12-lint-the-remaining-raw-button-forms.md)                     | 08         | resolved |
| [13: Decide on the duplicate phone Release actions](./issues/13-decide-on-the-duplicate-phone-release-actions.md) | 05         | resolved |
| [14: Give Button a wrapping option for the pasted overrides](./issues/14-give-button-a-wrapping-option.md)        | None       | resolved |
