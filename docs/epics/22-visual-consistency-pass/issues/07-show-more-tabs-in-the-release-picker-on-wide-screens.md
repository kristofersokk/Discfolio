# 07: Show more tabs in the Release picker on wide screens

**Type:** implementation

**What to build:** On wide screens the collection dialog's exact Release picker is narrower than its format tabs (401 px for 459 px at 1280 wide), so "Unknown" is cut off and only a thin scrollbar shows that there is more. The fade and chevron that ticket 05 gave phones show there too, wherever the tabs do not fit. The user chose this on 2026-12-27.

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] At any window width, tabs that do not fit show the fade and chevron on each side with more tabs, and tabs that fit show neither.
- [ ] A browser test covers the Release picker in the dialog at 1280 wide.
- [ ] Screenshots of the picker at 1280 and 390 wide are attached to the Answer.
