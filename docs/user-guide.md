# User guide

## Search and collections

Search accepts combined artist and album words or separate advanced fields.
Open a result and choose Editions before saving Library or Wishlist selections.
The standard Edition appears first, followed by named Editions alphabetically.
Add a named Edition manually when the catalog is incomplete. Selection changes
are not recorded until **Save selections** is pressed.

For an unspecified Release, select at least one Library Format; each selected
Format creates one Copy. Wishlist Formats are optional: an empty selection means
any Format is acceptable.

To identify a particular issuing, select an Edition and open **Choose exact
Releases**. The list includes its Releases and Unclassified Releases, including
those with unknown Formats. Select multiple Releases if needed; a multi-Format
Release is one selection. Choosing an exact Release does not add an unspecified
entry unless you also choose Formats or explicitly add one.

Wishlist entries remain independent of ownership, including for owned formats.
When adding to the Library, optionally remove a matching Edition or exact
Release wish. Existing multiple Copies are disclosed and preserved by ordinary
edits; removing an exact Release requires confirmation and removes all its
Copies.

Album and Edition Library and Wishlist controls show aggregate membership.
An inactive control opens the selection editor; an active control removes only
that list at the indicated scope, after confirmation. Use the three-dot actions
to edit selections or choose exact Releases without removing the whole scope.
Unclassified Releases are available in the Album editor.

Named Editions can be created without selecting a Release and saved with
independent Formats. Names are unique within each album, ignoring case and
surrounding whitespace. Catalog Release Formats describe the catalog issuing,
not personal ownership. The Releases section keeps Format tabs and title,
country, and date filters outside its bounded, scrollable list. It defaults to
newest-first ordering; choose title order to scan alphabetically. Incomplete
Release discovery is identified because filtered results may omit matches.
Each Release uses only its own front cover: confirmed missing art has a
placeholder, and retrieval failures can be retried. Supported vinyl sizes are
shown separately from source classifications and labeled with their scope
(Release or Album group). LP counts appear only when the source identifies LP
media; other known vinyl counts are distinguished, and incomplete medium data
does not produce a count. Explicitly named catalog Editions can be suggested
before saving; ambiguous Releases remain unclassified.

## Artist pages and offline use

The Artist tab searches names and aliases. Open an artist or an identifiable
album credit to browse their album-level discography. Discographies load
automatically, indicate when results are incomplete, and sort by release year.

Saved album details and formats remain available when MusicBrainz is offline.
Unsaved cover art is requested directly from the Cover Art Archive by the
browser. Artwork successfully retrieved for saved albums is stored in SQLite
and remains available offline. Edition artwork uses an associated Release when
available, falling back to Album artwork. Removing a normalized selection
retains cached artwork.

Opening an album starts Release discovery without adding it to either list.
Cached and incremental results remain usable while discovery continues;
completed discovery is fresh for 30 days. Incomplete or failed discovery can
be retried without losing shown results. The Release refresh icon forces a
new discovery without refreshing unrelated metadata.

For a saved album, **Refresh catalog metadata** separately updates saved source
details and artwork. Refresh preserves personal Edition names, Release
assignments, ownership, and wishes. Previously saved information remains
available offline.

Missing images do not block saving; artwork service and storage failures are
reported separately from missing images.
