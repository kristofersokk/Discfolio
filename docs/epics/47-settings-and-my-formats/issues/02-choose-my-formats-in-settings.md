# 02: Choose My formats in Settings

**Type:** implementation

**What to build:** A Settings page, reachable from the navigation, where the collector chooses My formats. The wish popover, the Library dialog and the Format filters then offer only those. Build the design chosen in 01. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A preference has a name, a schema and a default. One that was never set can be told from one set to its default, and an invalid stored value reads as the default.
- [ ] All four Formats are chosen at first. A change is saved at once and survives a restart. The last Format cannot be cleared, and the page says why.
- [ ] A failed save is shown beside the field with a retry, and the field shows what is stored.
- [ ] The popover, the dialog and the filters offer My formats, plus Formats that the entry or list already has.
- [ ] Changing My formats changes no Copy and no wish. A wish for any Format stays stored that way.
- [ ] The first render already follows the preference, without a visible change after loading.
- [ ] The page works by keyboard and screen reader and at 390 wide. It is linked from `/demo`, and the user guide describes it.
