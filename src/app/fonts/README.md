# Inter

The font of the interface, by The Inter Project Authors, under the
[SIL Open Font License 1.1](./OFL.txt).

- **Version:** Inter 4.001 (`git-66647c0bb`, from the font files' name table),
  as Google Fonts serves it under `fonts.gstatic.com/s/inter/v21/`.
- **Source:** the `woff2` files that
  `https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap`
  names, downloaded on 2027-01-01 and not changed, only renamed after their
  character sets. Google serves other, larger files to some browsers; these are
  the ones it serves to a macOS user agent, which `next/font/google` also built
  into the app. The license text is `ofl/inter/OFL.txt` of
  [google/fonts](https://github.com/google/fonts/tree/main/ofl/inter).
  `outputFileTracingIncludes` in `next.config.ts` copies it into the standalone
  output, at the same path, and so into the Docker image.
- **Contents:** upright, weights 100 to 900, no optical size axis. Italic is
  made up by the browser.

| File                       | Name on Google Fonts                                 |
| -------------------------- | ---------------------------------------------------- |
| `inter-cyrillic-ext.woff2` | `UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa2JL7W0Q5n-wU.woff2` |
| `inter-cyrillic.woff2`     | `UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa0ZL7W0Q5n-wU.woff2` |
| `inter-greek-ext.woff2`    | `UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa2ZL7W0Q5n-wU.woff2` |
| `inter-greek.woff2`        | `UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1pL7W0Q5n-wU.woff2` |
| `inter-vietnamese.woff2`   | `UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa2pL7W0Q5n-wU.woff2` |
| `inter-latin-ext.woff2`    | `UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa25L7W0Q5n-wU.woff2` |
| `inter-latin.woff2`        | `UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7W0Q5nw.woff2`   |

## Updating

Download the seven files again, keep the `unicode-range` of each in
[`inter.ts`](./inter.ts) the same as the stylesheet's, and compare the metrics
of the `Inter Fallback` face in [`globals.css`](../globals.css): they fit Arial
to Inter, so that text does not move when Inter arrives.
