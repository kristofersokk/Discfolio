import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';

import './support/no-request-spacing.ts';
import { searchAlbums } from '@/catalog/musicbrainz-albums';
import {
    demoPageArtistIds,
    demoVisualReviewTableMarkers,
    hasPreviewArtwork,
    previewAlbums,
    previewArtist,
    previewArtists,
    previewReleases,
    previewWishlistAlbums,
    renderDemoVisualReviewTable,
    searchPreviewArtists,
    searchPreviewReleaseGroups,
    searchPreviewReleases,
    browsePreviewReleaseGroupsByArtist,
    browsePreviewReleasesByArtist,
} from '@/demo-mode/fixtures';
import { realCatalogFixtures } from '@/demo-mode/real-catalog-fixtures';

test('demo catalog includes 100 real Library Albums and 50 Wishlist Albums', () => {
    assert.equal(previewAlbums.length, 100);
    assert.equal(previewWishlistAlbums.length, 50);
});

test('demo catalog includes RAYE and Tom Misch identities', () => {
    const titles = previewAlbums
        .concat(previewWishlistAlbums)
        .map((album) => album.title);

    assert.ok(titles.includes('THIS MUSIC MAY CONTAIN HOPE.'));
    assert.ok(titles.includes('Full Circle'));
});

test('demo catalog includes verified representative Release records', () => {
    assert.ok(previewReleases.length >= 8);
    assert.ok(
        previewReleases.some(
            (release) =>
                release.albumId === 'ae1ff272-3682-4e39-8f9b-2a9eb30eddc3' &&
                release.id === 'ef2dba2a-e41f-4ba3-bff8-8287534facf0',
        ),
    );
    assert.ok(
        previewReleases.some(
            (release) =>
                release.albumId === 'e6c09cdc-f128-4c56-a00e-a1a1872947fb' &&
                release.id === '8a503784-648b-4638-98f6-6d3ba624d198',
        ),
    );
});

test('demo artist and release-group responses filter to fixture matches', () => {
    const artists = searchPreviewArtists('artist:tom*', 0, 25);
    assert.ok(
        artists.items.some(
            (artist) => artist.id === 'fc3e8983-1f51-4c80-b2b5-146bf2162dc2',
        ),
    );
    assert.ok(
        artists.items.every((artist) =>
            artist.name.toLowerCase().includes('tom'),
        ),
    );

    const artistGroups = browsePreviewReleaseGroupsByArtist(
        previewArtist.id,
        0,
        25,
    );
    assert.equal(artistGroups.total, 1);
    assert.ok(
        artistGroups.items.every((group) =>
            group['artist-credit'].some(
                (credit) => credit.artist.id === previewArtist.id,
            ),
        ),
    );

    const search = searchPreviewReleaseGroups(
        'primarytype:album AND (artist:raye*) AND (releasegroup:hope*)',
        0,
        25,
    );
    assert.deepEqual(
        search.items.map((group) => group.id),
        ['ae1ff272-3682-4e39-8f9b-2a9eb30eddc3'],
    );
});

/** The query `searchAlbums` sends to MusicBrainz for what the user typed. */
async function albumSearchQuery(
    t: TestContext,
    input: { query?: string; artist?: string; album?: string },
) {
    const fetched = t.mock.method(globalThis, 'fetch', async () =>
        Response.json({ count: 0, 'release-groups': [] }),
    );
    await searchAlbums({
        query: '',
        artist: '',
        album: '',
        offset: 0,
        ...input,
    });
    const [url] = fetched.mock.calls[0]?.arguments ?? [];
    fetched.mock.restore();
    return new URL(String(url)).searchParams.get('query') ?? '';
}

test('demo Album search reads parentheses the user typed', async (t) => {
    const titles = async (input: Parameters<typeof albumSearchQuery>[1]) =>
        searchPreviewReleaseGroups(await albumSearchQuery(t, input)).items.map(
            (group) => group.title,
        );
    const deluxe = 'Hello, I Must Be Going! (Deluxe Edition)';
    const gravy = 'Sensational (Yung Gravy album)';

    assert.deepEqual(await titles({ query: '(Deluxe Edition)' }), [deluxe]);
    assert.deepEqual(await titles({ query: 'collins (deluxe' }), [deluxe]);
    assert.deepEqual(await titles({ album: '(Yung Gravy album)' }), [gravy]);
    assert.deepEqual(await titles({ artist: 'Yung Gravy', album: 'album)' }), [
        gravy,
    ]);
    assert.deepEqual(
        await titles({ artist: 'Phil Collins', album: '(Yung' }),
        [],
    );
});

test('demo plain-text search filters artists, Albums, and Releases', () => {
    const artists = searchPreviewArtists('tom misch', 0, 25);
    assert.deepEqual(
        artists.items.map((artist) => artist.id),
        ['fc3e8983-1f51-4c80-b2b5-146bf2162dc2'],
    );

    const albums = searchPreviewReleaseGroups('raye hope', 0, 25);
    assert.deepEqual(
        albums.items.map((group) => group.id),
        ['ae1ff272-3682-4e39-8f9b-2a9eb30eddc3'],
    );

    const releases = searchPreviewReleases(
        { query: 'full circle tom misch 2026' },
        0,
        25,
    );
    assert.deepEqual(
        releases.items.map((release) => release.id).sort(),
        [
            '85915680-f469-4ab7-bcc5-5c7a4fe7c50c',
            '8a503784-648b-4638-98f6-6d3ba624d198',
            'd52ac20b-83c9-4786-9a88-36f3e60307a0',
        ].sort(),
    );
});

test('demo release responses filter by album and artist', () => {
    const byAlbum = searchPreviewReleases(
        {
            releaseGroupId: '565bc302-648b-4f0e-a866-1794d6fa2211',
        },
        0,
        25,
    );
    assert.ok(byAlbum.items.length > 0);
    assert.ok(
        byAlbum.items.every(
            (release) =>
                release.albumId === '565bc302-648b-4f0e-a866-1794d6fa2211',
        ),
    );

    const byArtist = browsePreviewReleasesByArtist(
        '8be564c3-dfba-440b-af8c-4ffbceeef45e',
        0,
        100,
    );
    assert.ok(byArtist.total > 0);
    assert.ok(
        byArtist.items.every((release) =>
            previewAlbums.some(
                (album) =>
                    album.id === release.albumId &&
                    album.artistId === '8be564c3-dfba-440b-af8c-4ffbceeef45e',
            ),
        ),
    );
});

test('demo fixture models available and missing artwork honestly', () => {
    const withArtwork = previewReleases.find((release) =>
        hasPreviewArtwork('release', release.id),
    );
    const withoutArtwork = previewReleases.find(
        (release) => !hasPreviewArtwork('release', release.id),
    );
    assert.ok(withArtwork);
    assert.ok(withoutArtwork);
    assert.equal(
        hasPreviewArtwork(
            'release-group',
            '565bc302-648b-4f0e-a866-1794d6fa2211',
        ),
        true,
    );
    assert.equal(
        hasPreviewArtwork(
            'release-group',
            'ead21b33-dc38-32da-95ba-99dc5247189a',
        ),
        false,
    );
});

test('visual review guide table is generated from fixture data', () => {
    const normalizeTable = (value: string) =>
        value
            .trim()
            .split('\n')
            .filter(Boolean)
            .map((line) => {
                if (!line.includes('|')) return line.trim();
                return line
                    .split('|')
                    .map((cell) => {
                        const trimmed = cell.trim();
                        return /^-+$/u.test(trimmed) ? '---' : trimmed;
                    })
                    .join('|');
            })
            .join('\n');
    const file = readFileSync(
        join(process.cwd(), 'docs', 'real-catalog-demo.md'),
        'utf8',
    );
    const start = file.indexOf(demoVisualReviewTableMarkers.begin);
    const end = file.indexOf(demoVisualReviewTableMarkers.end);
    assert.ok(start >= 0);
    assert.ok(end > start);
    const table = file
        .slice(start + demoVisualReviewTableMarkers.begin.length, end)
        .trim();
    assert.equal(
        normalizeTable(table),
        normalizeTable(renderDemoVisualReviewTable()),
    );
});

test('demo catalog uses unique real source identities', () => {
    const releaseIds = realCatalogFixtures.map((album) => album.releaseGroupId);
    assert.equal(new Set(releaseIds).size, 150);

    assert.ok(
        realCatalogFixtures.some(
            (album) =>
                album.title === 'THIS MUSIC MAY CONTAIN HOPE.' &&
                album.artistId === '8be564c3-dfba-440b-af8c-4ffbceeef45e',
        ),
    );
    assert.ok(
        realCatalogFixtures.some(
            (album) =>
                album.title === 'Full Circle' &&
                album.artistId === 'fc3e8983-1f51-4c80-b2b5-146bf2162dc2',
        ),
    );
    assert.equal(
        previewArtists.find(
            (artist) => artist.id === 'fc3e8983-1f51-4c80-b2b5-146bf2162dc2',
        )?.name,
        'Tom Misch',
    );
});

test('the demo page links to the Artists whose portraits the demo downloads', () => {
    const name = (id: string) =>
        previewArtists.find((artist) => artist.id === id)?.name;
    const names = demoPageArtistIds.map(name);
    assert.equal(new Set(demoPageArtistIds).size, demoPageArtistIds.length);
    assert.ok(names.includes('RAYE'));
    assert.ok(names.includes('Tom Misch'));
    for (const album of previewAlbums.filter(
        (album, index) =>
            index < 2 ||
            ['THIS MUSIC MAY CONTAIN HOPE.', 'Full Circle'].includes(
                album.title,
            ),
    ))
        assert.ok(demoPageArtistIds.includes(album.artistId!), album.title);
});
