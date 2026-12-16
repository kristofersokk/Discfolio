# 11: Complete accessibility and responsive behavior

**Type:** implementation

**Status:** ready-for-agent

**What to build:** Complete the Edition-first workflows for keyboard, screen
reader, narrow-screen, and high-zoom users. Ensure controls and status are
named and operable, dialogs and menus have stable focus behavior, tabs are
keyboard operable, and unsaved changes are protected.

**Blocked by:** 07: Present Editions and Releases Edition-first, 08: Add scoped Album and Edition actions, 09: Keep sidebar counts stable, 10: Add artwork and page transitions

- [x] Library, Wishlist, Release, Edition, and menu controls have accessible
      names.
- [x] Status, loading, incomplete, and error updates are announced appropriately.
- [x] Dialogs and menus manage focus and return focus after dismissal.
- [x] Tabs and form controls work with keyboard alone.
- [x] Unsaved selections protect against unintended loss.
- [x] Edition cards, dialogs, tabs, menus, and controls remain usable at narrow
      widths and 200 percent zoom.
- [x] Personal released-Format evidence is absent from UI, behavior, and stored
      data.

## Answer

Action disclosures now close with Escape and return focus to their trigger.
Browser coverage verifies keyboard dismissal and focus return alongside the
existing responsive and Edition-selection accessibility workflows.
