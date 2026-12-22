# Real catalog demo visual review

The demo seeds an isolated temporary database with:

- 100 Library Albums and 50 distinct Wishlist Albums.
- Verified MusicBrainz release-group identities.
- Representative verified MusicBrainz Release records for visual review.

Collection browsing remains usable offline from the seeded text. Release and
metadata are loaded lazily from local mock services. Artwork is intentionally
not mirrored in the offline seed; artwork requests return 404 so the UI shows
honest placeholders instead of synthetic cover images.

## Representative Release subset

The table below is generated from `src/demo-mode/fixtures.ts`, including each
row's MusicBrainz provenance URL and the intended visual-review case.

<!-- BEGIN:demo-visual-review-table -->

| Album                                    | Artist          | MusicBrainz release                    | Verified source formats                         | Review characteristic  | Artwork behavior                             | Verification                                                                                                                                                                  |
| ---------------------------------------- | --------------- | -------------------------------------- | ----------------------------------------------- | ---------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| THIS MUSIC MAY CONTAIN HOPE.             | RAYE            | `ef2dba2a-e41f-4ba3-bff8-8287534facf0` | 12" Vinyl + 12" Vinyl                           | Standard               | Unverified in offline demo (404 placeholder) | Required RAYE example with 2x12" vinyl release detail. [MusicBrainz](https://musicbrainz.org/release/ef2dba2a-e41f-4ba3-bff8-8287534facf0)                                    |
| Full Circle                              | Tom Misch       | `8a503784-648b-4638-98f6-6d3ba624d198` | CD                                              | Standard               | Unverified in offline demo (404 placeholder) | Required Tom Misch example with CD release detail. [MusicBrainz](https://musicbrainz.org/release/8a503784-648b-4638-98f6-6d3ba624d198)                                        |
| Full Circle                              | Tom Misch       | `85915680-f469-4ab7-bcc5-5c7a4fe7c50c` | Digital Media                                   | Deluxe                 | Unverified in offline demo (404 placeholder) | Source title includes Deluxe. [MusicBrainz](https://musicbrainz.org/release/85915680-f469-4ab7-bcc5-5c7a4fe7c50c)                                                             |
| McCartney III                            | Paul McCartney  | `1f197be5-5b40-478d-b285-710d95b466aa` | 12" Vinyl                                       | Limited (placeholder)  | Unverified in offline demo (404 placeholder) | Source confirms official vinyl; limited treatment remains a user-owned placeholder. [MusicBrainz](https://musicbrainz.org/release/1f197be5-5b40-478d-b285-710d95b466aa)       |
| Live from the Forum MMXVIII              | Eagles          | `303383be-c7ef-46a2-b97e-75eae9a455b3` | CD + CD + Blu-ray                               | Gatefold (placeholder) | Unverified in offline demo (404 placeholder) | Source confirms multiformat release; gatefold packaging remains a user-owned placeholder. [MusicBrainz](https://musicbrainz.org/release/303383be-c7ef-46a2-b97e-75eae9a455b3) |
| Neil Young Archives Volume II: 1972–1976 | Neil Young      | `3bd2012f-318d-4c83-9350-f52f1c4b1646` | CD + CD + CD + CD + CD + CD + CD + CD + CD + CD | Box set                | Missing in source fixture (404 placeholder)  | 10-disc CD box-set case from source media. [MusicBrainz](https://musicbrainz.org/release/3bd2012f-318d-4c83-9350-f52f1c4b1646)                                                |
| What a Wonderful World                   | Louis Armstrong | `ee45da69-b883-3949-9027-4052b9da0218` | CD                                              | Standard               | Missing in source fixture (404 placeholder)  | Explicit missing-artwork placeholder case. [MusicBrainz](https://musicbrainz.org/release/ee45da69-b883-3949-9027-4052b9da0218)                                                |

<!-- END:demo-visual-review-table -->

## Derived Editions

These Albums have real MusicBrainz tracklists, so their Releases are grouped
into derived Editions:

- **THIS MUSIC MAY CONTAIN HOPE.** (RAYE): one Standard edition on vinyl and
  CD.
- **Full Circle** (Tom Misch): Standard edition (CD), Deluxe edition
  (digital) and an Unknown edition: the demo leaves out the tracks of one
  digital Release. The Library Copy is the Standard CD.
- **No Jacket Required** (Phil Collins): Standard edition (four LPs), Deluxe
  edition (the 2016 2CD and digital reissue) and "Expanded edition (+1
  track)" (the CDs and download that add "We Said Hello Goodbye"). The
  Library Copy is a 1985 CD, in the Expanded edition. A remastered 2020 LP
  stays in the Standard edition, because its recordings are the same.
- **Utgard** (Enslaved): one Standard edition on vinyl, CD and digital. The
  Library Copy is the vinyl.
- **Ten** (Girls Aloud, Wishlist): Standard edition (CD), "Deluxe edition (28
  tracks)" (2CD) and "Deluxe edition (32 tracks)" (the limited box set with
  two DVDs). The wish names the deluxe 2CD. A deluxe digital Release dated
  before the CD is left out, since its date would make it the Standard
  edition.

Every other demo Release has no tracklist and so is in its Album's Unknown
edition.

## Visual-review expectations

- Validate Library and Wishlist counts using the `/demo` links.
- Confirm RAYE and Tom Misch identities, then inspect their Release rows.
- Verify search and artist browsing results stay within this seeded fixture.
- Treat Limited and Gatefold labels as user-owned placeholders unless source
  metadata explicitly confirms them.
- Verify Release artwork endpoints return 404 and the UI shows honest
  placeholders without blocking collection browsing.

## Known limits

- Several fixture Artist IDs remain unverified against independent source
  evidence and require triage before they can be treated as fully confirmed.
- The offline demo intentionally does not verify or mirror live cover images;
  artwork requests return 404 placeholders until live-art verification work is
  triaged.
