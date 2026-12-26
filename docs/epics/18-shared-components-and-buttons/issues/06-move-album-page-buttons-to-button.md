# 06: Move the Album page buttons to Button

**Type:** implementation

**What to build:** Every raw button and button-classed element on the Album page, its dialogs and its menus' triggers uses the shared Button.

**Blocked by:** 03, 05

**Status:** resolved

- [x] No raw button element or button class remains in the Album page's components.
- [ ] No visual change beyond the chosen variants. Not fully met: the Answer lists differences beyond the variants, and global CSS still restyles the ⋯ trigger, the heading toggle and the artwork Retry (epic review M5, in its design round).

## Answer

Every raw button element and global `.button` / `.secondary-button` class in the Album page's components now uses the shared `Button`, and a source test (`tests/album-page-buttons.test.ts`) fails if one comes back. (The epic review folded that test into the 08 lint rule and deleted it.) Browser tests already find these buttons by role and name and pass unchanged.

- **Retry, Retry artwork, Reload page** (page error, Release list, artwork errors, collection dialog): `outline`, as the old `secondary-button` looked.
- **Close and Cancel** (metadata, Move and Rename dialogs): `outline`, through `Dialog.Close render={<Button />}`. The dialog submit buttons are plain `primary` buttons (`size='inherit'` and the `.button` class are gone).
- **Menu triggers (⋯)**: `Menu.Trigger render={<Button variant='ghost' size='icon-lg' />}` keeping the 44 px round target.
- **Edition heading toggle**: a `ghost` `Button` that keeps its own padding, radius and chevron.
- Dead CSS removed: `.dialog-actions > .button`, `.format-dialog > .button`, `.compact-dialog .button`, and the toggle and trigger colours the Button now owns. The retry buttons' small sizes in artwork errors are kept through `[data-slot='button']` selectors.
- Visible differences beyond the variants: Button text is `font-medium` (600 before), Retry and dialog buttons are the 36 px `md` size, and the ⋯ and heading-toggle hover is the Button's ghost hover (`--color-border`) instead of a 6–10% tint.

Sticky-heading check (live 390 demo, scrolled normally): not a bug. An Edition's heading is `position: sticky` and sits over its own Release row as that row scrolls under it; each heading sits directly above its first row at rest, with no empty band. The overlap in the full-page screenshot was only the sticky heading captured mid-page. Nothing caused by 18/05.

Screenshots (changes outlined): Release rows with ⋯ triggers [1280](../screenshots/18-06/18-06-rows-1280.png), [390](../screenshots/18-06/18-06-rows-390.png); Move dialog Cancel [1280](../screenshots/18-06/18-06-move-1280.png), [390](../screenshots/18-06/18-06-move-390.png); metadata dialog Close [1280](../screenshots/18-06/18-06-meta-1280.png), [390](../screenshots/18-06/18-06-meta-390.png).

![Rows](../screenshots/18-06/18-06-rows-1280.png)

![Move dialog](../screenshots/18-06/18-06-move-390.png)
