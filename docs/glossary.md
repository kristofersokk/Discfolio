# Discfolio glossary

This glossary holds agreed terms for music collections and pricing.
Use the terms consistently in conversation, documentation, and code, and
update them as understanding evolves. It holds only music-collection terms;
development terms, such as check levels and app tests, are defined in the
[conventions](conventions.md) part where they apply.

## Language

**Album**:
A musical work that can have multiple **Editions**.

**Artist**:
A person, group, or other entity associated with music.

**Artist image**:
A photo shown for an **Artist**, taken from Wikimedia Commons through the
artist's Wikidata entry. Only freely licensed photos are shown: CC BY, CC BY-SA,
CC0 or public domain. Each is credited with its author when known, its licence
and a link to its Commons file. An Artist without one shows a placeholder.
_Avoid_: Artist portrait, Artist photo

**Album artist**:
An **Artist** credited to an **Album** as a whole, alone or with other artists.

**Edition**:
A version of an **Album**, such as a standard, deluxe, or anniversary version:
the **Releases** of the album that share one tracklist, whatever their
**Formats**. A collector can also make an **Edition**, named by them, and move
**Releases** into it.

**Standard edition**:
The **Edition** with the tracklist of the **Album's** earliest official
**Release**.

**Expanded edition**:
An **Edition** whose tracklist holds all of the **Standard edition's**
recordings and more, with no keyword such as Deluxe in its **Releases**;
named with its number of extra tracks, such as "Expanded edition (+1 track)",
or with all its tracks when the Standard edition repeats recordings and has as
many.

**Unknown edition**:
Where an **Album's** **Releases** go when their **Edition** cannot be
determined, until a collector assigns them to one.

**Format**:
A way an **Edition** is held or released, such as vinyl, CD, digital, or
cassette. Digital ownership means owned or downloaded music, not streaming
subscription access alone.

**Release**:
A particular issuing of an **Album**, which can differ from another release by
format, country, label, or other details. Multiple releases can correspond to
one **Edition**.

**Packaging**:
The physical presentation of a **Release**, such as a gatefold sleeve, distinct
from its **Edition** and **Format**.

**Disc**:
One medium of a **Release**, such as a vinyl record, a CD or a digital
medium, with its position, format, optional title and tracks. MusicBrainz
calls it a medium. A Release's Discs can differ in format, such as CD + DVD.

**Tracklist fingerprint**:
The sorted set of MusicBrainz recording IDs on all **Discs** of a **Release**,
pregap and data tracks included. Releases with one fingerprint share a
tracklist, whatever their **Formats**. A Release with a Disc that lists no
tracks has no fingerprint, which an empty one is not.

**Disambiguation**:
A short catalog comment that tells otherwise identical **Releases** apart,
such as "marigold yellow vinyl". It is neither an **Edition** name nor a
**Packaging**.

**Release event**:
Where and when a **Release** came out: a country or region and a date. A
Release can have several.

**Copy**:
An owned physical or digital instance of an **Edition**, optionally identified
as a specific **Release**.

**Whole-Edition Copy** (or **wish**):
A **Copy** or wish that names no **Release**. One for a **Standard edition** or
an **Unknown edition** means that kind of Edition of its **Album**, so it
follows the kind to whichever Edition holds it now. A Copy or wish that names
a **Release** stays with that Release's Edition. When MusicBrainz moves the
Release to another saved Album, it stays in its old Album and Edition until the
collector moves it to the new one.

**Library**:
The collection of a person's owned **Copies**. An exact **Release** is never
both owned and wanted: adding it to the Library removes the **Wishlist**'s wish
for that exact Release in the same save, and a Release in the Library cannot
be wished for. This holds across Albums, such as when the Copy is still in the
Album that listed the Release before. A wish for its whole **Edition** is kept.

**Wishlist**:
The collection of **Editions** or specific **Releases** a person wants,
optionally specifying desired **Formats**. An **Edition** can be on the
wishlist and in the **Library**, but an exact **Release** is never both: it
leaves the wishlist when it is added to the Library, and a Release in the
Library cannot be added to the wishlist. A wish for its whole Edition stays.
