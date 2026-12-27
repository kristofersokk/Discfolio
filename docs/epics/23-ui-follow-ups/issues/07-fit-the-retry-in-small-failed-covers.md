# 07: Fit the retry in small failed covers

**Type:** design

**What to build:** A cover that could not be loaded shows its message and retry inside the cover's own square, which cuts them off where the square is small. In the collection dialog's exact Releases (64px, 48px on phones) the "Retry artwork" button is wider than the cover and cut on both sides; on phones an Edition card's cover (72px) cuts the message and the "Retry" link. In phone Release rows (390 wide) "Retry artwork" sticks out about 12px on both sides of the 100px cover. Give small failed covers a form that fits, such as an icon-only retry with an accessible name. Found in 23/01; the cut was there before it. Screenshots: [exact Releases at 1280](../screenshots/23-01/17-picker-retry-artwork-1280.png), [at 390](../screenshots/23-01/17-picker-retry-artwork-390.png), [Edition cards at 390](../screenshots/23-01/21-failed-edition-cards-390.png).

**Blocked by:** None

**Status:** needs-triage

- [ ] The retry is fully visible and usable at every cover size.
