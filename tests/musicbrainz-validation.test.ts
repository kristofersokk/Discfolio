import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test, type TestContext } from 'node:test';
import { CatalogError } from '@/catalog/catalog-error';
import { browseReleases } from '@/catalog/musicbrainz-releases';
import { getAlbumForRefresh, searchAlbums } from '@/catalog/musicbrainz-albums';
import { getArtistLinks } from '@/catalog/musicbrainz-artists';

const albumId = '00000000-0000-4000-8000-000000000001';
const releaseId = '00000000-0000-4000-8000-000000000002';
const artistId = '00000000-0000-4000-8000-000000000003';

async function withCatalog(
    respond: (url: URL) => unknown,
    run: () => Promise<void>,
): Promise<void> {
    const server = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(respond(url)));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const previous = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
    try {
        await run();
    } finally {
        if (previous === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previous;
        server.close();
        await once(server, 'close');
    }
}

function warnings(t: TestContext): () => string[] {
    const warn = t.mock.method(console, 'warn', () => undefined);
    return () =>
        warn.mock.calls.map((call) => call.arguments.map(String).join(' '));
}

test('unknown MusicBrainz fields are ignored', async (t) => {
    const logged = warnings(t);
    await withCatalog(
        () => ({
            created: '2026-12-21T00:00:00.000Z',
            count: 1,
            offset: 0,
            'new-top-level-field': { nested: true },
            'release-groups': [
                {
                    id: albumId,
                    title: 'Kid A',
                    'primary-type': 'Album',
                    'first-release-date': '2000-10-02',
                    'future-field': ['anything'],
                    'artist-credit': [
                        {
                            name: 'Radiohead',
                            joinphrase: '',
                            artist: {
                                id: artistId,
                                name: 'Radiohead',
                                'future-field': 1,
                            },
                        },
                    ],
                },
            ],
        }),
        async () => {
            const page = await searchAlbums({
                query: 'kid a',
                artist: '',
                album: '',
                offset: 0,
            });
            assert.deepEqual(
                page.albums.map(({ id, title, artist, year, credits }) => ({
                    id,
                    title,
                    artist,
                    year,
                    credits,
                })),
                [
                    {
                        id: albumId,
                        title: 'Kid A',
                        artist: 'Radiohead',
                        year: '2000',
                        credits: [
                            { id: artistId, name: 'Radiohead', joinPhrase: '' },
                        ],
                    },
                ],
            );
            assert.equal(page.nextOffset, null);
        },
    );
    assert.deepEqual(logged(), []);
});

test('an invalid optional MusicBrainz field becomes unknown and is logged', async (t) => {
    const logged = warnings(t);
    await withCatalog(
        () => ({
            'release-count': 1,
            releases: [
                {
                    id: releaseId,
                    title: 'Kid A',
                    status: 'Official',
                    date: '2000-10-02',
                    country: 42,
                    'label-info': [],
                    'artist-credit': [],
                    media: [
                        { format: 'CD', tracks: [] },
                        null,
                        { format: 12, tracks: [] },
                    ],
                    'release-group': {
                        'primary-type': 'Album',
                        'secondary-types': 'Live',
                    },
                },
            ],
        }),
        async () => {
            const page = await browseReleases(albumId, 0);
            const [release] = page.releases;
            assert.ok(release);
            assert.equal(release.id, releaseId);
            assert.equal(release.date, '2000-10-02');
            assert.equal(release.country, null);
            assert.deepEqual(release.formats, ['cd']);
            assert.deepEqual(release.formatDescriptions, ['CD']);
            assert.equal(release.mediaKnown, false);
            assert.deepEqual(release.classifications, [{ name: 'Album' }]);
        },
    );
    const messages = logged();
    for (const field of [
        'releases.0.country',
        'releases.0.media.1',
        'releases.0.media.2.format',
        'releases.0.release-group.secondary-types',
    ])
        assert.ok(
            messages.some((message) => message.includes(field)),
            `${field} is logged in ${JSON.stringify(messages)}`,
        );
});

test('only lowercase MBIDs are accepted as IDs', async (t) => {
    const logged = warnings(t);
    let id = albumId;
    const search = async () =>
        (
            await searchAlbums({
                query: 'kid a',
                artist: '',
                album: '',
                offset: 0,
            })
        ).albums.map((album) => album.id);
    await withCatalog(
        () => ({
            count: 1,
            'release-groups': [{ id, title: 'Kid A', 'primary-type': 'Album' }],
        }),
        async () => {
            assert.deepEqual(await search(), [albumId]);
            // MusicBrainz still has version 3 MBIDs, such as the one of the
            // Release Group No Jacket Required.
            id = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
            assert.deepEqual(await search(), [id]);
            for (id of [
                '00000000-0000-0000-0000-000000000001',
                'ABCDEF00-0000-4000-8000-000000000001',
            ])
                await assert.rejects(
                    search(),
                    (error: unknown) =>
                        error instanceof CatalogError && error.status === 502,
                    id,
                );
        },
    );
    assert.equal(
        logged().filter((message) => message.includes('release-groups.0 in'))
            .length,
        2,
    );
});

test('a response missing a field that its include returns is an error', async (t) => {
    const errors = t.mock.method(console, 'error', () => undefined);
    t.mock.method(console, 'warn', () => undefined);
    await withCatalog(
        (url) =>
            url.pathname.startsWith('/release-group/')
                ? { id: albumId, title: 'Kid A', 'primary-type': 'Album' }
                : { id: artistId, name: 'Radiohead' },
        async () => {
            await assert.rejects(
                getAlbumForRefresh(albumId),
                (error: unknown) =>
                    error instanceof CatalogError &&
                    error.status === 502 &&
                    /invalid/u.test(error.message),
            );
            await assert.rejects(
                getArtistLinks(artistId),
                (error: unknown) =>
                    error instanceof CatalogError && error.status === 502,
            );
        },
    );
    const messages = errors.mock.calls.map((call) =>
        call.arguments.map(String).join(' '),
    );
    assert.ok(
        messages.some((message) => message.includes('artist-credit')),
        JSON.stringify(messages),
    );
    assert.ok(
        messages.some((message) => message.includes('relations')),
        JSON.stringify(messages),
    );
});
