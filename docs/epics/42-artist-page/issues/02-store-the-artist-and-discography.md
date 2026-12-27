# 02: Store the Artist and discography

**Type:** implementation

**What to build:** An Artist page that was loaded completely once shows its Artist and discography from the database, and updates them in the background when they are older than 7 days. See the [spec](../spec.md).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] After a complete load, a reload and a restart of the app show the page without a MusicBrainz request for the Artist or its Albums.
- [ ] A stored discography older than 7 days is shown at once and updated in the background. New Albums appear and vanished ones go when the update is complete, and the page does not jump.
- [ ] While MusicBrainz is busy or down, a stored discography stays, without an error for the background update, and the next visit tries again.
- [ ] "Refresh discography" updates at any age, reports its result, and keeps the stored discography when it fails or is interrupted.
- [ ] An unfinished first load stores nothing, and an update is stored in one write.
- [ ] A stored discography shows the same Albums, eligibility and notice about unreadable items as the load that stored it.
- [ ] Two visits at the same time do not mix their pages. The Answer says how that is ensured.
- [ ] The user guide says what is stored and for how long it is fresh.
