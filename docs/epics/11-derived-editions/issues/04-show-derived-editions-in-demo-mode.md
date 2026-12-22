# 04: Show derived Editions in demo mode

**Type:** implementation

**What to build:** Demo Albums show derived Editions, including at least one Deluxe edition and one Unknown edition, so a demo user can see how grouping works.

**Blocked by:** 02: Name and order derived Editions.

**Status:** resolved

- [x] Demo fixtures include tracklists that derive a Standard, a Deluxe and an Unknown edition for at least one Album.
- [x] Demo seed Copies and wishes reference derived Editions.
- [x] The demo fixture and seed tests pass; demo-mode screenshots at desktop and mobile widths are recorded in the Answer.

## Answer

- **Albums.** Four demo Albums now have real MusicBrainz tracklists
  besides RAYE's (one Standard edition on vinyl and CD):
    - **Full Circle** (from 02): Standard edition (CD), Deluxe edition
      (digital) and an Unknown edition.
    - **No Jacket Required**: Standard edition (four LPs), Deluxe edition
      (the 2016 2CD and digital reissue, "deluxe edition" in the
      disambiguation) and "Expanded edition (+1 track)" (two 1985 CDs and a
      2011 download that add "We Said Hello Goodbye"). A remastered 2020 LP
      stays in the Standard edition because its recordings are the same.
      Its existing AU LP now has its real tracklist.
    - **Utgard**: one Standard edition on vinyl, CD and digital.
    - **Ten** (Wishlist): Standard edition (CD), "Deluxe edition (28
      tracks)" (2CD) and "Deluxe edition (32 tracks)" (the limited box set
      with two DVDs), so the track-count rule shows.
- **Data.** Tracklists, titles, dates, countries, disambiguations, barcodes,
  Packaging, labels (with their real MBIDs; fixture labels now carry an
  `id`) and artwork availability come from read-only MusicBrainz requests
  made for this ticket. Each Album uses a subset of its Releases: No Jacket
  Required has 50 in MusicBrainz, and with all of them its CD tracklist
  would be the larger group and take the Standard edition. Ten leaves out a
  deluxe digital Release dated 2012-01-01, before the CD, which would make
  the deluxe tracklist the Standard edition. `docs/real-catalog-demo.md`
  lists the demo's derived Editions.
- **Copies and wishes.** The No Jacket Required Copy is a 1985 CD, in the
  Expanded edition; the Utgard Copy is the vinyl, in the Standard edition;
  the Ten wish names the deluxe 2CD, so it is in "Deluxe edition (28
  tracks)". Full Circle's Copy stays on its Standard CD. Wishes for Albums
  without Releases still go to an Unknown edition without Releases.
- **Tests.** `tests/demo-derived-editions.test.ts` seeds the demo database
  and checks, through the Editions and selections routes, each Album's
  Editions, Formats and Release counts and where its Copies and wishes are.
- **Screenshots** (demo mode, 1280px and 390px), full pages:
  `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/no-jacket-required-desktop.png`, `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/no-jacket-required-mobile.png`,
  `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/utgard-desktop.png`, `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/utgard-mobile.png`, `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/ten-desktop.png`,
  `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/ten-mobile.png`. Crops of the Editions section and each Release
  card's chips, with the derived Editions and Edition chips outlined in red:
  `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/no-jacket-required-desktop-editions-crop.png`,
  `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/no-jacket-required-mobile-editions-crop.png`,
  `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/utgard-desktop-editions-crop.png`, `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/utgard-mobile-editions-crop.png`,
  `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/ten-desktop-editions-crop.png`, `C:/Users/krist/AppData/Local/Temp/claude/s/148578196531/scratchpad/11-04-demo/ten-mobile-editions-crop.png`.
  Full Circle's Editions are unchanged since 02.
- **Follow-ups:** [08](./08-show-packaging-none-as-no-packaging.md)
  (digital Releases show a "None" Packaging chip).
