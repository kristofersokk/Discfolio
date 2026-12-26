# 21: Collapsible sidebar — issue map

## Decisions-so-far

- The [spec](./spec.md) defines the scope.
- 03 waits for 02 because both change the navigation component.
- [01](./issues/01-design-the-sidebar-and-phone-navigation.md): Desktop: B1, the quiet floating panel; phone: P1, the floating bottom bar
- [02](./issues/02-build-the-collapsible-sidebar.md): The sidebar is built from 48rem up; one Navigation feeds the same items to it and to the top bar that 03 replaces
- [03](./issues/03-build-the-phone-navigation.md): Below 48rem a floating bottom bar replaces the top bar; page end, focus, dialogs and safe areas keep clear of it

## Issue order

| Ticket                                                                                                  | Blocked by | Status       |
| ------------------------------------------------------------------------------------------------------- | ---------- | ------------ |
| [01: Design the sidebar and phone navigation](./issues/01-design-the-sidebar-and-phone-navigation.md)   | None       | resolved     |
| [02: Build the collapsible sidebar](./issues/02-build-the-collapsible-sidebar.md)                       | 01         | resolved     |
| [03: Build the phone navigation](./issues/03-build-the-phone-navigation.md)                             | 02         | resolved     |
| [04: Browse controls overlap at tablet widths](./issues/04-browse-controls-overlap-at-tablet-widths.md) | None       | resolved     |
| [05: Safari may forget the sidebar state](./issues/05-safari-may-forget-the-sidebar-state.md)           | None       | needs-triage |
| [06: Phone bar labels are cut with large text](./issues/06-phone-bar-labels-cut-with-large-text.md)     | None       | needs-triage |
