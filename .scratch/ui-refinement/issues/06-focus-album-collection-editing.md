# 06: Focus Album identity and collection editing

**What to build:** Make Album identity and collection status prominent while allowing collectors to manage standard Edition Library and Wishlist Formats without a wall of forms.

**Blocked by:** 01: Integrate shadcn/ui with Base UI.

**Status:** ready-for-agent

- [ ] Emphasize artwork, title, Artist, year, and concise Library and Wishlist status, with clear, nonmodal access to add or edit actions; retain existing Album navigation and saved-data offline use.
- [ ] Present standard Edition owned and desired Format editing in accessible contained workflows. Preserve the different meanings of ownership and desire, an empty Wishlist selection meaning any Format, and the explicit option to remove a Wishlist entry when adding to Library.
- [ ] Give each dialog an accessible name, appropriate initial focus, focus containment, Escape and close controls, and focus restoration. Protect unsaved edits from accidental dismissal and associate validation and server errors with the relevant controls.
- [ ] Preserve visible save progress, errors and retry paths, destructive removal confirmations, and warnings when final saved Album data and artwork would be deleted; never silently change the other list.
- [ ] Exercise open, edit, save, cancel, validation and server failures, unsaved-change protection, keyboard and focus behavior, warnings, Wishlist independence, and offline saved-data workflows in browser tests. Check responsive layouts, contrast, and representative populated, loading, and error states.
- [ ] Capture before/after screenshots of representative screens and perform a screen-reader spot check of the Album and editing workflows.
