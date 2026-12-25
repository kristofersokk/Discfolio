# 02: Design the collection actions and buttons

**Type:** design

**What to build:** Two throwaway prototypes of the Library and Wishlist actions in every place they appear (Album hero, Edition cards, Release rows on desktop and phone, collection dialog), with one owned colour, and the button variants, sizes and disabled style that follow. Desktop crops first, then phone; iterate until the user approves.

**Blocked by:** None

**Status:** resolved

- [x] Prototypes and screenshots follow the conventions' visual design rule.
- [x] The chosen action states, Button variants, sizes and disabled style are recorded in the Answer with screenshots.

## Answer

Chosen after four rounds (throwaway Playwright prototype, candidate A2 of the
round 4 sheet), from the user's feedback.

**Palette** (semantic tokens; no `library`, `library-mark` or `brand` tokens,
the Library uses `secondary`):

| Token                                                               | Hex                                       |
| ------------------------------------------------------------------- | ----------------------------------------- |
| `background`                                                        | `#171d19`                                 |
| `surface`                                                           | `#242d27`                                 |
| `border` (controls: `#6b7d71`)                                      | `#415047`                                 |
| `foreground`                                                        | `#f5f2e8`                                 |
| `muted-foreground`                                                  | `#b7c2b9`                                 |
| `primary` (ivory) / `primary-foreground`                            | `#f5f2e8` / `#171d19`                     |
| `secondary` (green, also the owned colour) / `secondary-foreground` | `#2fb86a` / `#04210f`                     |
| `tertiary` (yellow) / `tertiary-foreground`                         | `#e8c986` / `#171d19`                     |
| `wishlist` (gold) / `wishlist-mark` (heart and text)                | `#e0a526` / `#f2c660`                     |
| `destructive` / `destructive-foreground`                            | `#b83f37` / `#ffffff`                     |
| `ring`, links, pending                                              | `tertiary` (`#e8c986`)                    |
| disabled                                                            | each variant's own colours at 40% opacity |

- **Primary** is the one main action per view, ivory so it never competes with
  the state colours. **Secondary** is the current Library green: ordinary
  green actions and the owned state share it. **Tertiary** is yellow and also
  marks links, the focus ring and pending. **Wishlist** gold stays its own
  token so its state does not change with tertiary.
- All text pairs pass WCAG AA (5.5 to 15.3:1; secondary text 6.66:1, tertiary
  10.71:1); green on surface is 5.53:1 and the control border 3.24:1 for non-text 3:1.
  Disabled text is exempt.

**Library and Wishlist actions** (one shared molecule, same look everywhere):

- Not owned: outline button with the outlined icon. Owned: solid `secondary`
  with the filled Library icon and "In Library". Wished: gold outline, filled
  heart, "On Wishlist". Pending: spinner in place of the icon, tertiary
  outline. Disabled (such as Wishlist for an Edition already in the Library):
  the outline button at 40% opacity with a not-allowed cursor.
- Because owned and secondary share a colour, owned stays recognisable by the
  filled icon and the "In Library" label.
- Album hero: labelled, md. Edition cards: icon-only squares, sm. Release rows
  on desktop: labelled, sm. Release rows on phone: icon-only 32 px buttons beside
  the actions menu, replacing today's small green mark. Collection dialog:
  Edition switches on are solid `secondary` with a dark knob that stays visible
  (the real switch draws its knob as a background gradient; a prototype
  `background` override had hidden it, so keep the gradient); Save selections is
  primary and Close is outline.

**Button:** variants primary (ivory), secondary (green), tertiary (yellow),
outline, ghost, destructive and link (tertiary, underlined); sizes sm 32 px,
md 36 px, lg 44 px and icon (square, same heights); radius `rounded-md`.
Disabled is the variant's own colours at 40% opacity, a not-allowed cursor and
no hover; no dashed or grey style. Close, Cancel and Back-style actions use
outline, so green only means owned or a positive action.

**Rounds:** (1) A of two candidates (A separate bordered buttons, B joined
pill group); (2) A with colour variants, library stays green, custom
primary/secondary/accent, no default Tailwind palettes, A2 picked; (3) fix the
dialog switch knob, green secondary and yellow tertiary, disabled as faded own
colours, phone layout; (4) the current Library green becomes secondary; then
outline for Close and Cancel and no separate `library` colours.

Screenshots: [before (today), desktop 1280](../screenshots/18-02/18-02-before-today-1280.png),
[final desktop 1280](../screenshots/18-02/18-02-final-desktop-1280.png),
[final phone 390](../screenshots/18-02/18-02-final-phone-390.png). The palette
strip in the final sheet still lists `library` and `library-mark` swatches; they
are dropped (see ticket 09).

![Final desktop](../screenshots/18-02/18-02-final-desktop-1280.png)

![Final phone](../screenshots/18-02/18-02-final-phone-390.png)
