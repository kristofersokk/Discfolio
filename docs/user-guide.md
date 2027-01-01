# User guide

## Search and collections

Search accepts one query and shows Artist matches before Album matches. Either
result type remains available when the other search fails; retries and
pagination are independent. Completed pages are saved across restarts. Pages
remain fresh for 24 hours; stale pages can be reused for up to 30 days while
the app refreshes them. The line above the results says when saved results were
saved. Press **Search** to fetch fresh results, also for an unchanged query. If
a refresh fails, for example because MusicBrainz is down, the page shows the
saved results, if there are any, and the line offers **Retry**. Open an Album
result to add it to your Library or Wishlist.

An Album result says **In Library** when you have a Copy of the Album, and
**On Wishlist** when you wish for the Album, one of its Editions or one of its
Releases. The Artist page marks its Albums in the same way. If it cannot be
loaded which Albums are saved, either page says so above the Albums, and
**Retry saved albums** tries again.

Editions are derived from the Releases' tracklists: the Standard edition holds
the Releases with the original tracklist, and the Unknown edition holds every
other Release, including those whose tracks MusicBrainz does not list. The
Standard edition appears first. An Album whose Releases are not known yet
offers the Unknown edition.

An off Library control, or **Manage Library** in the Album's three-dot menu, opens
the Library dialog, where you choose which Editions you own. For an unspecified
Release, select at least one Format; each selected Format creates one Copy.
Changes are not recorded until **Save selections** is pressed.

To identify a particular issuing, select an Edition and open **Choose exact
Releases**. The list includes the Edition's Releases, including those with
unknown Formats. Select multiple Releases if needed; a multi-Format
Release is one selection. Choosing an exact Release does not add an unspecified
entry unless you also choose Formats or explicitly add one.

Use the Format segments and filter field on the Library and Wishlist pages to
find matching entries. The filter checks Album title, Artist, and Edition name;
matching an Album or Artist includes all its matching Editions. An any-Format
Wishlist entry matches every specific Format. Sort by Album title, Artist, or
date added; date sorting uses the newest matching entry for each Album and puts
undated entries last. The URL keeps these choices when you reload or return
from an Album, and the total Album count is not changed by filters.

Each card lists its Editions with their Formats. A wish for an Album in any
Edition stands first, as “Any edition”, with its Formats on a line below, and
the filter field finds it by those words. A Library Edition with a Copy of
no known Format says “Unknown format”, and a Wishlist Edition without chosen
Formats says “Any format”. A long title is cut to two lines; point at it or focus
it to read it whole.

New Copies and wishes record when they were added. Editing an
existing entry preserves its date; removing it and adding it again records a
new date. Older entries without a recorded date remain undated.

Wishlist entries remain independent of ownership, including for owned formats.
When adding to the Library, optionally remove a matching Edition or exact
Release wish. Existing multiple Copies are disclosed and preserved by ordinary
edits; removing an exact Release requires confirmation and removes all its
Copies.

The heart beside an Album's title is an Album wish: a wish for the Album in any
Edition, in any Format or only in the Formats you choose. You can add it before
Discfolio knows the Album's Editions. Press the heart to open its popover, choose
the Formats and press **Add**; press it again to change the Formats and
**Save**, or to **Remove** the wish, which is not asked twice. Closing the
popover any other way changes nothing. The heart is on only for the Album wish
itself. A number on its corner counts the Album's Editions and Releases that you
wish for separately; point at the heart, or open the popover, to read how many of
each. Adding, changing or removing the Album wish leaves those wishes as they
are, and they leave it as it is.

The heart on an Edition's card works the same way for that Edition: it is on only
for a wish for the whole Edition, and a number on its corner counts the wishes for
its exact Releases. If the Edition has changed or gone since the page loaded, the
wish is not saved; the page shows the current Editions and asks you to choose
again.

The heart in a Release's row wishes for that exact Release, in its own Formats.
One press adds the wish and another removes it. A Release in your Library cannot
be wished for, nor can one that you have under another Album; point at the heart
to read why.

When you add a Copy, the message at the top names the Album wish and the wish for
its Edition that it fulfils: those for any Format or for one of the Copy's. Press
**Remove from Wishlist** there to remove them, or leave them as they are; the
hearts can remove them at any time. The message stays for 12 seconds, and longer
while you point at it or its button has the focus. On a keyboard, F6 goes to the
button and back. A wish that you have changed meanwhile is removed only if the
Copy still fulfils it.

The Library controls of an Album and its Editions show whether anything of it is
in your Library. An off control opens the Library dialog; an on one removes the
Copies of that Album or Edition, after confirmation. Use the three-dot actions to
edit the Library selections or choose exact Releases without removing everything.
A Release's Library control adds a Copy at once, and opens the Library dialog when
you own it. The confirmation lists what is removed. The Album's details and your Edition
corrections are always kept, also after the last entry is removed, and are there
if you add the Album again.
If Copies or wishes of the Album were added or removed meanwhile, for example in
another tab, a save from the Library dialog changes nothing, and neither does a
removal that would remove a Copy the confirmation did not list. The page shows
what is saved now and asks you to choose again.
An Edition's actions also list its associated catalog Releases; Editions
themselves do not have a MusicBrainz identity. Each Release card names the
Edition derived for it. When MusicBrainz adds a Release, Copies and wishes keep
their Edition; one that names an exact Release follows that Release. When
MusicBrainz moves a Release to another Album you have saved, the Release moves
there, but Copies and wishes that name it stay where you saved them. The card of
their Edition then says “Release moved”, with a **Go to** button for the new
Album. There, the Release says “In your Library under” or “On your Wishlist
under” and the old Album's title, and cannot be added again. Press **Move here**,
in the Releases section or among the exact Releases of the Library dialog, to
move all its Copies and its wish to the new Album. The move is saved at once and
keeps the dates they were added.

Catalog Release Formats describe the catalog issuing,
not personal ownership. The Releases section lists the newest Releases
first. Narrow it with the Format tabs and the filters beside them: **Packaging**,
**Discs**, **Tracks** and **Country**. A filter appears only when the Album's
Releases differ in that detail. Press one to open its values, each with its number
of Releases, and choose as many as you like: a Release has to match one of them,
and also the other filters and the Format tab. A Release of several countries is
found under each of them. A list with more than 10 values has a search field.
Releases with a detail that the catalog does not know are under **Unknown**, apart
from those with **No packaging** and from digital ones, which have no disc count.
**Clear** in a list clears that filter, and **Clear** at the end of the bar clears
them all; both leave the Format tab. Incomplete
Release discovery is identified because filtered results may omit matches.
Each Release uses only its own front cover: confirmed missing art has a
placeholder, and retrieval failures can be retried. Supported vinyl sizes are
shown separately from source classifications, such as Album or EP. LP counts
appear only when the source identifies LP media; other known vinyl counts are
distinguished, and incomplete medium data does not produce a count. Each Release card also shows its number of discs,
the format of each disc, such as 2× 12" Vinyl or CD + DVD, and its total track
count; its metadata table lists each disc's position, format, title and track
count. A digital Release shows no number of discs. A Release that came out in
several countries shows the first and how many others, such as United Kingdom
+2: point at the number, move the keyboard focus to it or tap it to see them all.
Cards also show the Release's Packaging, such as Gatefold Cover, and
its disambiguation, such as marigold yellow vinyl. The metadata table lists the
barcode, labels with catalog numbers, every release country and date, the
status and MusicBrainz's data quality, each with its origin. Details
MusicBrainz does not list are shown as unknown. A Release that MusicBrainz
lists as having none shows "No barcode", "No packaging" or "no catalog number"
there instead, and its card has no Packaging chip when it has no Packaging.

Discfolio does not analyze images to infer vinyl color. When a catalog source
provides color text, it remains source-provided; missing color information
remains unknown.

## Artist pages and offline use

The Artist tab searches names and aliases. Open an artist or an identifiable
album credit to browse their album-level discography. Discographies load
automatically, indicate when results are incomplete or a request fails, say
when some albums from MusicBrainz could not be read, and default to newest year
first with unknown years last. Filter by Album or Artist
text and sort by newest year, oldest year, or title. Filtering and sorting
remain available while more pages load.

Once a discography has loaded completely, it is stored with the Artist's name,
type, country and disambiguation, whether or not you saved any of the Albums.
From then on the page opens from storage, also after a reload or restart and
when MusicBrainz is busy or down. A stored discography is fresh for 7 days. An
older one is still shown at once, and your visit updates it in the background:
new Albums appear and removed ones go when the whole update has arrived. If the
update fails, or the discography changes at MusicBrainz during it, the page stays
as it is and your next visit tries again. Stored discographies do not expire.
**Refresh discography** in the Artist actions menu loads the discography and the
Artist's details again at any age and reports the result; if it fails or you leave, the stored discography is kept. A discography
that did not finish loading is not stored: returning to it goes on where it
stopped, and a reload starts over.

The Artist's image is stored too, and so is that an Artist has none. A missing
image is looked for again when the discography is updated or refreshed. If a
service cannot be reached then, the placeholder stays and your next visit looks
again.

The Artist description is the introduction of the Artist's article in the English
Wikipedia, found through the Artist's Wikidata entry. A long one is cut off after
four lines: **Read more** shows all of it and **Show less** shortens it again.
Below it, **Wikipedia** opens the article and **CC BY-SA 4.0** the text's
licence. The description is stored, and fetched again when the discography is
updated or refreshed. If that fails, the stored one stays and your next visit
tries again. An Artist without an English article has no description.

Returning to an Artist restores your position. Saved-only Albums are identified
only after catalog discovery completes without losing an Album. Search says
in the same way when some of its results could not be read.

Saved album details and formats remain available when MusicBrainz is offline.
Use the Artist, Album, Release, or Edition three-dot menu to open the
corresponding MusicBrainz entry in a new tab; an Edition menu links only its
associated Releases.
Unsaved cover art is requested directly from the Cover Art Archive by the
browser. Artwork successfully retrieved for saved albums is stored in SQLite
and remains available offline. The Release covers you have seen in an Album's
Releases section are stored too, whether or not the Album is saved; **Refresh
album metadata** updates those of a saved Album. Edition artwork uses an
associated Release when available, falling back to Album artwork. Removing a
normalized selection retains cached artwork.

Opening an album starts Release discovery without adding it to either list.
Cached and incremental results remain usable while discovery continues;
completed discovery is fresh for 30 days, or for one day when part of
MusicBrainz's answer could not be read; the page then says that results may be
incomplete. Incomplete or failed discovery can be retried without losing shown
results. From the Album actions menu, **Refresh
releases** forces a new discovery without refreshing album metadata.

For a saved album, **Refresh album metadata** separately updates saved source
details and artwork. The refresh actions are distinct and available in the
Album actions menu. A metadata refresh asks you to retry only when a retry can
help, as after a cover that failed to load; when MusicBrainz sent details that
could not be read, it finishes and says so. Metadata refresh preserves ownership and wishes. Previously saved information remains
available offline.

Choose **View metadata** in an Artist, Album, Edition, or Release actions
menu to inspect available values and their origins. Conflicting source values
remain separate; **Displayed** identifies a value used in the view. Unknown
means its origin was not recorded, and Local inference identifies a local
grouping or derived value. An Edition is a local grouping, not a catalog
identity. Legacy unknown values are preserved ahead of provider refreshes
because they may contain corrections.

Missing images do not block saving; artwork service and storage failures are
reported separately from missing images.
