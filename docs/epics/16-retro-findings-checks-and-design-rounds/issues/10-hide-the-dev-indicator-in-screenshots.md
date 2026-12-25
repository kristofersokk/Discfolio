# 10: Hide the Next.js dev indicator in screenshots

**Type:** implementation

**What to build:** The Next.js dev indicator ("N" badge) shows in every screenshot and covers content, such as an Edition card on phones. Screenshots taken with `npm run shot` leave it out; the dev server keeps it for people browsing.

**Blocked by:** None

**Status:** resolved

- [x] Screenshots at 1280 and 390 wide show no dev indicator.
- [x] Browsing the dev server still shows it.

## Answer

- `devIndicators: false` in `next.config` would hide it for everyone, so `shot` instead injects `nextjs-portal { display: none !important; }` into the shot page after it loads. The dev server and normal browsing are unchanged.
- Probed at 390 wide: the indicator button is 36x36 at (20, 844) before the style and 0x0 after it. Shots at 1280 and 390 wide: `.scratch/shots/ind-1280.png`, `.scratch/shots/ind-390.png` (recipe `collection-dialog`).
