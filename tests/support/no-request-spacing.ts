// Importing this stops requests to the fake MusicBrainz catalog from waiting
// for each other, in this test process only. It puts a queue in place of the
// one src/catalog/musicbrainz-request.ts would make, so it must be imported
// before that module. It also drops the wait after an HTTP 429 or 503, so a
// test that asserts spacing, Retry-After, busy, timeout or budget behaviour
// must not import it.
if (globalThis.discfolioMusicBrainzQueue)
    throw new Error('Import no-request-spacing before the catalog.');

globalThis.discfolioMusicBrainzQueue = {
    tail: Promise.resolve(),
    get nextRequestAt() {
        return 0;
    },
    set nextRequestAt(_time: number) {},
};
