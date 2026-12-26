# 03: Extend the shared Button

**Type:** implementation

**What to build:** Button renders as a button or a Next link, takes a leading, trailing or only icon, requires an accessible name when icon-only, has a link variant, uses the chosen variants and sizes and a clear disabled style, and keeps pending and the press guard.

**Blocked by:** 01, 02, 09

**Status:** resolved

- [x] Icon-only Button without an accessible name fails type checking.
- [x] Button as a link navigates and looks like the button form.
- [x] Pending and the press guard behave as before.
- [x] Tested through its public props.

## Answer

`src/components/atoms/button.tsx` (tests: `tests/button.test.ts`, through
public props with `renderToStaticMarkup`; the type test is checked by
`npm run typecheck`).

- Props: `variant` (`primary` default, `secondary`, `tertiary`, `outline`,
  `ghost`, `destructive`, `link`), `size` (`sm` 32, `md` 36 default, `lg` 44,
  `icon-sm` 32, `icon` 36, `icon-lg` 44 squares, and `inherit` for the global
  `.button` call sites), `leadingIcon`, `trailingIcon`, `pending`, `disabled`,
  and `href` (renders a Next `Link` with the same classes; a disabled link
  renders an `aria-disabled` anchor without `href`; `pending` is for buttons
  only).
- An icon size requires `aria-label` or `aria-labelledby`; without one the
  props fail type checking (`@ts-expect-error` test).
- Disabled (and `data-disabled`) is the variant's own colours at 40%, a
  not-allowed cursor and no hover (hover classes use `not-data-disabled`).
  Pending keeps full opacity and a wait cursor. While pending, the Spinner
  replaces `leadingIcon`; without one, the existing Spinner space is kept.
- The old `default` variant is now `primary` and the `default`, `sm` and `lg`
  sizes are `md`, `sm` and `lg` (`lg` grows from 40 to 44 px); no existing
  call site used the old names, so none changed.
- The press guard logic is unchanged; its behaviour stays covered by the
  existing browser tests (pending Save in `tests/browser.test.ts`), because
  it needs a real DOM. Follow-up 10 asks for a unit test.
