# Headless component library options

Researched: 2026-12-15. Scope: which headless (unstyled, accessible) React
component library, if any, suits Discfolio's Next.js app. This is research, not
a decision; if adopted, record it in [decisions](../decisions/README.md).

Citation keys: **[R-…]** are local repository files and **[W-…]** are web
primary sources listed at the end. Release dates reflect the moment of research.

## Summary

- **Recommended shortlist: Base UI, React Aria Components, Radix Primitives.**
  Headless UI is a fourth, narrower option.
- **Lead recommendation: Base UI** (`@base-ui/react`). It is MIT, unstyled,
  published as one tree-shakable package, with release v1.9.0 on
  2026-10-09 [W-base-releases][W-base-quickstart][W-base-license]. It fits the
  existing Tailwind 4 setup with no extra styling layer.
- **Choose React Aria Components instead** if form-heavy, internationalized,
  or complex widgets (Select, ComboBox, date/number fields) matter more than
  a small API; it has 50+ components and built-in i18n [W-ra-home].
- **Add nothing yet.** Conventions say to add dependencies only for a real need
  [R-conventions] `docs/conventions.md:13-14`. Evaluate adoption against a
  concrete interaction rather than adding a library just for visual polish.

## What the repository does today

| Fact                                                                    | Source                           |
| ----------------------------------------------------------------------- | -------------------------------- |
| Next.js `^16.5.1`, React `^19.3.1`, TypeScript `^7.0.2`.                | [R-package] `package.json:35-45` |
| Styling is Tailwind CSS 4 via `@tailwindcss/postcss`.                   | `package.json:40,50`             |
| No UI component, icon, or headless library is installed.                | `package.json:35-52`             |
| Prefer server components; use client components only for interactivity. | `docs/conventions.md:22-24`      |
| Dependencies are added only when they solve a real need.                | `docs/conventions.md:13-14`      |

## Comparison

| Criterion         | Base UI                                                                        | React Aria Components                                           | Radix Primitives                                                             | Headless UI                                                         |
| ----------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Accessibility     | WAI-ARIA keyboard and focus handling; tested with screen readers [W-base-a11y] | "Top-tier accessibility" and i18n built in [W-ra-home]          | Follows WAI-ARIA authoring practices [W-radix-a11y]                          | Dialog traps focus, locks scroll, hides rest from AT [W-hui-dialog] |
| Styling           | Unstyled; Tailwind, CSS Modules, any approach [W-base-quickstart]              | Vanilla CSS and Tailwind starters [W-ra-start]                  | Unstyled primitives [W-radix-readme]                                         | Renderless, designed for Tailwind [W-hui-dialog]                    |
| Component breadth | Many (Combobox, Menu, Select, Toast, Drawer, OTPField…) [W-base-releases]      | 50+ [W-ra-home]                                                 | Broad (Dialog, Toast, Tooltip, Slider…) [W-radix-releases]                   | Menu, Dialog, Combobox, Listbox, Tabs, forms [W-hui-home]           |
| License           | MIT [W-base-license]                                                           | Apache-2.0 [W-ra-license]                                       | MIT [W-radix-readme]                                                         | MIT [W-hui-license]                                                 |
| Maintenance       | Release v1.9.0, 2026-10-09 [W-base-releases]                                   | `react-aria-components` 1.23.0 is latest release [W-ra-release] | Commit on 2026-12-15 [W-radix-commits]; changelog updates [W-radix-releases] | `@headlessui/react` 2.2.10 is latest release [W-hui-release]        |

### Integration tradeoffs

- **Server/client boundary.** Interactive widgets must be client components
  [R-conventions] `docs/conventions.md:22-24`. React Aria's own starter wraps
  its Select in a `'use client'` file [W-ra-start], so expect the same thin
  client wrappers for any of these libraries. Keep wrappers small and pass
  plain data in.
- **Base UI setup.** Needs an `isolation: isolate` root so portaled popups
  stack correctly, plus `body { position: relative }` for iOS 26+ Safari
  dialog backdrops [W-base-quickstart]. Both go in the root layout/global CSS.
- **Pre-styled path.** shadcn/ui uses Base UI as its unstyled foundation
  [W-base-quickstart]; React Aria's starters can be installed through shadcn
  [W-ra-start]. Either can bootstrap styled components if hand-styling is
  too slow.
- **Radix.** Offers per-primitive subpath imports and improved tree-shaking
  [W-radix-releases]. The README's license/ownership line lists WorkOS as the
  copyright holder [W-radix-readme].
- **Headless UI** covers fewer widgets (no toast, tooltip, or slider in the
  listed components) [W-hui-home], so it is the weakest fit if the UI grows.
- **Lock-in.** Each library has its own API; switching later means rewriting
  wrappers, not just styles. Centralizing usage in `src/components/ui/` limits
  the blast radius.

## Recommendation

1. Do not add a library until a widget needs one.
2. When it does, evaluate **Base UI** first: MIT, recent releases, one
   package, Tailwind-friendly.
3. Switch the pick to **React Aria Components** if complex form controls or
   localization become central, accepting Apache-2.0 (permissive, with a
   patent grant) and a larger API surface.
4. Prefer not to choose Headless UI (narrow set) unless only a few widgets
   are ever needed.

## Gaps and uncertainties

- **Not verified:** actual React 19.3 / Next 16 / TypeScript 7 compatibility
  of each library (peer dependency ranges not checked); bundle sizes; real
  screen-reader test results. Run a spike before adopting.
- **Maintenance:** GitHub API release timestamps were fetched but their date
  format was ambiguous (shown as `04/07/2026` and `12/02/2026`), so exact
  Headless UI and React Aria dates are not stated. Treat "latest release" as
  the only verified claim.
- **Radix governance:** README names WorkOS as copyright holder; I did not
  research long-term roadmap commitments, so that risk is unassessed.
- The React Aria home page was truncated; claims rely on the visible hero text.
- Headless UI v2 docs were only partially read (home page and v1 dialog page);
  the dialog behaviour cited comes from the v1 page.

## Sources

- **[R-package]** `package.json`; **[R-conventions]** `docs/conventions.md`.
- **[W-base-quickstart]** <https://base-ui.com/react/overview/quick-start>
- **[W-base-a11y]** <https://base-ui.com/react/overview/accessibility>
- **[W-base-releases]** <https://base-ui.com/react/overview/releases>
- **[W-base-license]** <https://raw.githubusercontent.com/mui/base-ui/master/LICENSE>
- **[W-ra-home]** <https://react-aria.adobe.com/>
- **[W-ra-start]** <https://react-aria.adobe.com/getting-started>
- **[W-ra-license]** <https://raw.githubusercontent.com/adobe/react-spectrum/main/LICENSE>
- **[W-ra-release]** <https://api.github.com/repos/adobe/react-spectrum/releases/latest>
- **[W-radix-readme]** <https://raw.githubusercontent.com/radix-ui/primitives/main/README.md>
- **[W-radix-a11y]** <https://www.radix-ui.com/primitives/docs/overview/accessibility>
- **[W-radix-releases]** <https://www.radix-ui.com/primitives/docs/overview/releases>
- **[W-radix-commits]** <https://api.github.com/repos/radix-ui/primitives/commits?per_page=1>
- **[W-hui-home]** <https://headlessui.com/>
- **[W-hui-dialog]** <https://headlessui.com/v1/react/dialog>
- **[W-hui-license]** <https://raw.githubusercontent.com/tailwindlabs/headlessui/main/LICENSE>
- **[W-hui-release]** <https://api.github.com/repos/tailwindlabs/headlessui/releases/latest>

---

# Follow-up (2026-12-15): shadcn/ui, daisyUI and Tailwind component libraries

Scope: the user asked specifically about shadcn/ui, daisyUI and other
Tailwind-oriented libraries. The sections above are unchanged. New citation
keys use **[W2-…]**; sources are listed at the end of this follow-up.

## Follow-up summary

- **shadcn/ui distributes component source** into your repo rather than
  relying solely on a prebuilt component package [W2-shadcn-intro]. For
  example, its dialog has Base UI, Radix UI and React Aria variants
  [W2-shadcn-dialog].
- **daisyUI is CSS only**: a Tailwind plugin of semantic class names, no
  React components or behavior [W2-daisy-intro]. Accessibility for anything
  interactive is yours to implement.
- **HeroUI v3** is a real package: styled React components on Tailwind v4 and
  React Aria Components, Apache-2.0 [W2-heroui].
- **Flagged risk (needs a spike): the repo's `--color-accent` token overlaps
  daisyUI's, and the repo's other tokens overlap shadcn's.** Not a confirmed
  issue; see below.
- **Updated recommendation:** evaluate shadcn/ui for styled components and
  daisyUI for a class-based styling system. Test the theme-token overlap
  before choosing either.

## Repo facts relevant to this follow-up

| Fact                                                                                                                                             | Source                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| Theme tokens are `--color-background`, `--color-surface`, `--color-foreground`, `--color-muted`, `--color-accent`, `--color-border` in `@theme`. | `src/app/theme.css:1-8`                                                        |
| `--color-accent` (`#e8c986`, a gold brand colour) is used for focus outline, links, primary buttons, selected borders and `accent-color`.        | `src/app/theme.css:6`; `src/app/globals.css:5,54,71,92-93,114-115,164,213,246` |
| Tailwind is wired through `@tailwindcss/postcss`, the same setup the Tailwind and daisyUI Next.js guides use.                                    | `package.json:40`; [W2-tw-next][W2-daisy-next]                                 |

## Comparison

| Criterion             | shadcn/ui                                                                            | daisyUI                                                                                     | HeroUI v3                                                                         | Tailwind Plus (paid)                                                |
| --------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Styled or headless    | Styled; open code on top of a headless layer [W2-shadcn-intro]                       | Styled CSS classes; no JS behavior [W2-daisy-intro]                                         | Styled components [W2-heroui]                                                     | Not verified (page is login-gated) [W2-plus]                        |
| Distribution          | Copied source via CLI plus npm deps such as `@base-ui/react` [W2-shadcn-intro]       | npm dev dependency and Tailwind plugin [W2-daisy-install]                                   | npm package, updated by version bump [W2-heroui]                                  | Not verified                                                        |
| Accessibility owner   | Underlying library supplies behavior; you own the copied top layer [W2-shadcn-intro] | You: modal docs offer legacy checkbox/anchor methods with no Esc close [W2-daisy-modal]     | React Aria Components supplies focus, keyboard, screen-reader support [W2-heroui] | Not verified                                                        |
| License               | MIT (repo) [W2-shadcn-license]                                                       | MIT [W2-daisy-license]                                                                      | Apache-2.0 [W2-heroui]                                                            | Not verified; commercial license implied by login gate, unconfirmed |
| Tailwind 4 / React 19 | Documented for both [W2-shadcn-tw4]                                                  | Documented for Tailwind 4 plugin and Next.js; no React dependency [W2-daisy-next]           | Built for React 19 and Tailwind v4 [W2-heroui]                                    | Not verified                                                        |
| Theming               | CSS variables and `@theme inline`; `.dark` class [W2-shadcn-theme]                   | 35 built-in themes via `@plugin "daisyui" { themes: … }` and `data-theme` [W2-daisy-themes] | CSS variables, Tailwind utilities, BEM [W2-heroui]                                | Not verified                                                        |
| Maintenance (latest)  | `shadcn@4.24.1` 2026-12-04; commit 2026-12-15 [W2-gh-shadcn]                         | `v5.8.3` 2026-11-26 [W2-gh-daisy]                                                           | `v3.2.9` 2026-12-08 [W2-gh-heroui]                                                | n/a                                                                 |

### Details and tradeoffs

- **shadcn/ui.** Its docs say "This is not a component library. It is how you
  build your component library" and describe editing component code directly
  [W2-shadcn-intro]. Tailwind v4 and React 19 are documented, components lost
  `forwardRef`, gained `data-slot` attributes, and colors moved to OKLCH
  [W2-shadcn-tw4]. Theming uses semantic pairs such as `primary` and
  `primary-foreground`, set under `:root` and `.dark` and exposed through
  `@theme inline` [W2-shadcn-theme]. Tradeoffs: you own and must maintain the
  copied files (updates to copied code require separate attention), and
  it adds `components.json`, a CLI, and extra dependencies. The component
  docs offer Base UI, Radix UI and React Aria variants for dialog
  [W2-shadcn-dialog].
- **daisyUI.** A class-based styling approach that can be used without
  client-side JavaScript for static and native controls [W2-daisy-intro].
  Its modal docs recommend the native `<dialog>` method
  and mark checkbox and anchor methods as legacy; those two cannot close
  with Esc or lock background interaction [W2-daisy-modal]. Anything
  beyond what native elements provide may need a headless library or custom
  code. The Next.js guide notes a Turbopack /
  Lightning CSS issue fixed with `"browserslist": "> 1%"` [W2-daisy-next];
  this repo's bundler setup was not checked.
- **HeroUI.** Closest to "install and use", with built-in accessibility via
  React Aria Components, but it is a second design system to adopt wholesale
  and ties the app to its component API and theming conventions [W2-heroui].
- **Tailwind Plus.** Its pages redirected to a login, so license terms
  (component or template licence, per-project limits) could not be verified.
  Do not assume it is open source.
- **Licence distinction.** shadcn's `LICENSE.md` covers the repo; I did not
  verify whether registry items, blocks or third-party registries carry
  different terms [W2-shadcn-license]. For each copied item, confirm its
  source licence.

## Flagged: theme token naming collision (spike needed, not confirmed)

**daisyUI.** daisyUI defines its colours as `--color-primary`,
`--color-accent`, `--color-neutral`, `--color-base-100/200/300`,
`--color-base-content`, `--color-info`, `--color-success`, `--color-warning`
and so on, applied per theme [W2-daisy-colors]. The repo already defines
`--color-accent` in `@theme` (`src/app/theme.css:6`) with a gold brand value.
Both would write the same CSS variable name. Possible effects, **all
unverified**: a daisyUI theme could override the repo's accent inside
`[data-theme]` scope or vice versa, changing the focus outline, links and
buttons that read `var(--color-accent)` (`src/app/globals.css:5,54,71,92`);
or daisyUI's `accent-content` pairing could be unused. I only saw part of
daisyUI's colour table (truncated after `warning`), so I cannot say whether
`--color-background`, `--color-foreground`, `--color-muted`, `--color-border`
or `--color-surface` also collide.

**shadcn/ui.** Its theme exposes `--color-background`, `--color-foreground`,
`--color-muted`, `--color-accent` and `--color-border` through
`@theme inline`, plus `primary`, `card`, `popover`, `ring` and others
[W2-shadcn-theme]. Five of the repo's six tokens share names with shadcn's,
and the meanings differ: in shadcn, `accent` is a subtle hover or selected
surface paired with `accent-foreground`, whereas here it is the brand colour
[W2-shadcn-theme]. Running `init` or adding components could therefore
overwrite or reinterpret the existing tokens. Again unverified in this repo.

**Suggested spike (no implementation done here):**

1. In a throwaway branch, add each library to a scratch page and note whether
   the existing pages' colours change.
2. Check how `@theme` variables and daisyUI/shadcn variables resolve when
   both define `--color-accent`, including inside `[data-theme]` / `.dark`.
3. Decide whether to rename the repo tokens (for example `--color-brand`) or
   map them onto the library's semantic names, and record it as a decision.

## Updated recommendation

1. Evaluate adoption against the desired visual refinement and interaction needs.
2. Try shadcn/ui with an appropriate headless variant after the token spike
   above. It gives styled defaults you own, at the cost of maintaining copied
   code. Base UI directly remains an unstyled alternative.
3. Use daisyUI only if the team wants class-name-level styling for simple
   markup; it does not replace a headless library for interactive widgets,
   and its `--color-accent` overlap needs the spike first.
4. Consider HeroUI v3 only if adopting a complete styled system is acceptable.
5. Do not consider Tailwind Plus until its licence is read while logged in.

## Follow-up limitations

- shadcn docs pages are navigation-heavy, so I read its source MDX on GitHub
  (intro, Tailwind v4, theming); the theming file was read in two parts and
  the default theme scaffold was truncated. The Next.js install page could not
  be fully retrieved, so its CLI steps were not verified.
- daisyUI colour list truncated; daisyUI accessibility claims beyond the modal
  page were not found, which is not proof that none exist.
- Tailwind Plus, and any licence distinction between its components and
  templates, is unverified (login-gated).
- No version compatibility (React 19.3, Next 16, Tailwind 4.3, TypeScript 7)
  was tested; only documentation statements are cited.
- GitHub "latest release" dates come from the API at research time.

## Follow-up sources

- **[W2-shadcn-intro]** <https://raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/content/docs/(root)/index.mdx>
- **[W2-shadcn-dialog]** <https://ui.shadcn.com/docs/components/base/dialog>
- **[W2-shadcn-tw4]** <https://raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/content/docs/(root)/tailwind-v4.mdx>
- **[W2-shadcn-theme]** <https://raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/content/docs/(root)/theming.mdx>
- **[W2-shadcn-license]** <https://raw.githubusercontent.com/shadcn-ui/ui/main/LICENSE.md>
- **[W2-gh-shadcn]** <https://api.github.com/repos/shadcn-ui/ui/releases/latest>
- **[W2-daisy-intro]** <https://daisyui.com/docs/intro/>
- **[W2-daisy-install]** <https://daisyui.com/docs/install/>
- **[W2-daisy-next]** <https://daisyui.com/docs/install/nextjs/>
- **[W2-daisy-themes]** <https://daisyui.com/docs/themes/>
- **[W2-daisy-colors]** <https://daisyui.com/docs/colors/>
- **[W2-daisy-modal]** <https://daisyui.com/components/modal/>
- **[W2-daisy-license]** <https://raw.githubusercontent.com/saadeghi/daisyui/master/LICENSE>
- **[W2-gh-daisy]** <https://api.github.com/repos/saadeghi/daisyui/releases/latest>
- **[W2-heroui]** <https://heroui.com/docs/react/getting-started>
- **[W2-gh-heroui]** <https://api.github.com/repos/heroui-inc/heroui/releases/latest>
- **[W2-tw-next]** <https://tailwindcss.com/docs/installation/framework-guides/nextjs>
- **[W2-plus]** <https://tailwindcss.com/plus> (redirects to a login page)
