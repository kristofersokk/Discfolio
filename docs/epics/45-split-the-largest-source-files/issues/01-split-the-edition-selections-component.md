# 01: Split the Edition selections component

**Type:** implementation

**What to build:** Split `src/app/albums/[id]/edition-selections.tsx` into components, hooks and plain functions with one purpose each. See the [spec](../spec.md).

**Blocked by:** None

**Status:** resolved

- [x] The state and saving of the dialog, its rows and its plain functions are in separate files, and `EditionSelections` puts them together.
- [x] A change to one of these parts can be made without reading the others whole.
- [x] The existing tests pass with the same assertions, and the dialog looks and works as before at desktop and mobile widths.
- [x] The Answer lists the new files with the purpose and line count of each.

## Answer

`edition-selections.tsx` went from 2,479 lines to 209. All files are in `src/app/albums/[id]/`:

| File                       | Purpose                                                                                             | Lines |
| -------------------------- | --------------------------------------------------------------------------------------------------- | ----- |
| `edition-selections.tsx`   | Puts the parts together: the hooks, the hero, the cards, the dialog, the error with its Retry       | 209   |
| `selection-requests.ts`    | The requests for the Album's selections and wishes, and the reading of their answers                | 79    |
| `library-draft.ts`         | Plain functions of the draft: its rows, a row after a move, what a save sends, whether it was saved | 197   |
| `use-change-queue.ts`      | Runs changes one after the other (`inTurn`)                                                         | 17    |
| `use-saved-selections.ts`  | The selections as they are saved: loading, showing answers, the error and its Retry                 | 105   |
| `use-outdated-notice.ts`   | The message that a change was refused because the page was outdated                                 | 43    |
| `use-library-draft.ts`     | The unsaved choices and what they were made from                                                    | 105   |
| `use-wish-changes.tsx`     | Saves the hearts' wishes, and offers to remove fulfilled ones                                       | 171   |
| `use-library-removal.ts`   | Removes the Copies of the Album or an Edition                                                       | 90    |
| `use-release-changes.ts`   | The changes of one exact Release: add, remove the wish, move here                                   | 213   |
| `use-exact-releases.ts`    | Loads the Releases that the dialog offers, and keeps which pickers are open                         | 101   |
| `use-library-dialog.ts`    | Opens, closes and saves the dialog, with its focus and questions                                    | 282   |
| `library-dialog.tsx`       | The dialog with its form and buttons                                                                | 142   |
| `edition-choices.tsx`      | One Edition in the dialog: its switch and formats                                                   | 132   |
| `exact-release-picker.tsx` | An Edition's exact Releases in the dialog, by format                                                | 118   |
| `exact-release-choice.tsx` | One exact Release in the dialog                                                                     | 168   |
| `collection-controls.tsx`  | The Library buttons and hearts of the Album and its Editions                                        | 178   |
| `album-hero.tsx`           | The top of the page with the Album's menu and metadata                                              | 164   |
| `edition-cards.tsx`        | The Editions section with the dialogs its menus open                                                | 166   |
| `edition-card.tsx`         | One Edition's card with its menu                                                                    | 233   |

- **Who holds the state:** the draft, the open pickers and the error stay in hooks that `EditionSelections` calls, above the dialog, so they outlive its closing as before. `LibraryDialog` and its rows hold none.
- **Order of the hooks:** the draft comes before the wishes and the Release changes, because an answer to this page's own change also updates what the draft was made from (`showOwn`).
- **Compared before and after** in demo mode at 1280 and 390 wide: 36 states at each width, among them the dialog's choices, questions, failures, a move and a fulfilled wish. The DOM, checked and disabled inputs, focus and requests match. The pictures differ only in the Releases list, by as much as two runs of the same code do, so none are saved here.
- **Tests:** none changed, so none was removed or weakened. As nothing behaves differently, no test was seen failing first.
