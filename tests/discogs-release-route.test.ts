import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { GET } = await import('@/app/api/albums/[id]/discogs-releases/route');

const albumId = '00000000-0000-4000-8000-000000000001';

async function withCatalogs(
    work: (context: {
        requests: string[];
        authHeaders: string[];
        musicBrainzRequests: string[];
        route: () => Promise<Response>;
    }) => Promise<void>,
    credentials = true,
    title = 'This Music May Contain Hope',
    releaseId = 987654,
) {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    const previousMbUrl = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const previousFetch = globalThis.fetch;
    const requests: string[] = [];
    const authHeaders: string[] = [];
    const musicBrainzRequests: string[] = [];
    process.env.DISCFOLIO_MUSICBRAINZ_URL = 'https://musicbrainz.test/ws/2/';
    if (credentials) {
        process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
        process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    } else {
        delete process.env.DISCOGS_CONSUMER_KEY;
        delete process.env.DISCOGS_CONSUMER_SECRET;
    }
    globalThis.fetch = async (input, init) => {
        const url = new URL(
            input instanceof Request ? input.url : input.toString(),
        );
        if (url.origin === 'https://musicbrainz.test') {
            musicBrainzRequests.push(url.toString());
            return Response.json({
                id: albumId,
                title,
                'primary-type': 'Album',
                'first-release-date': '2025-04-25',
                'artist-credit': [
                    {
                        name: 'Raye',
                        artist: {
                            id: '00000000-0000-4000-8000-000000000002',
                            name: 'Raye',
                        },
                    },
                ],
            });
        }
        if (url.origin !== 'https://api.discogs.com')
            return previousFetch(input, init);
        requests.push(url.toString());
        authHeaders.push(new Headers(init?.headers).get('authorization') ?? '');
        if (url.pathname === '/database/search')
            return Response.json({
                pagination: {
                    page: 1,
                    pages: 1,
                    items: 1,
                    per_page: 50,
                },
                results: [
                    {
                        id: releaseId,
                        type: 'release',
                        title,
                    },
                ],
            });
        if (url.pathname === `/releases/${releaseId}`)
            return Response.json({
                id: releaseId,
                title,
                artists: [{ name: 'Raye' }],
                labels: [{ name: 'Human Re Sources', catno: 'HRS-001' }],
                country: 'UK',
                released: '2025-04-25',
                formats: [
                    {
                        name: 'Vinyl',
                        qty: '2',
                        descriptions: ['LP', 'Album', 'Gatefold'],
                    },
                ],
                identifiers: [],
                notes: 'A controlled fixture.',
                images: [{ uri: 'https://example.invalid/art.jpg' }],
            });
        throw new Error('Unexpected Discogs endpoint.');
    };

    try {
        await work({
            requests,
            authHeaders,
            musicBrainzRequests,
            route: () =>
                GET(
                    new Request(
                        `http://localhost/api/albums/${albumId}/discogs-releases?page=1`,
                    ),
                    { params: Promise.resolve({ id: albumId }) },
                ),
        });
    } finally {
        globalThis.fetch = previousFetch;
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
        if (previousMbUrl === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousMbUrl;
    }
}

test('Discogs Release discovery returns validated transient details with attribution identity', async () => {
    await withCatalogs(
        async ({ requests, authHeaders, musicBrainzRequests, route }) => {
            const response = await route();
            assert.equal(response.status, 200);
            assert.equal(response.headers.get('cache-control'), 'no-store');
            assert.deepEqual(await response.json(), {
                results: [
                    {
                        id: '987654',
                        title: 'This Music May Contain Hope',
                        artists: ['Raye'],
                        identifiers: [],
                        labels: [
                            {
                                name: 'Human Re Sources',
                                catalogNumber: 'HRS-001',
                            },
                        ],
                        country: 'UK',
                        date: '2025-04-25',
                        formats: [
                            {
                                name: 'Vinyl',
                                quantity: '2',
                                descriptions: ['LP', 'Album', 'Gatefold'],
                            },
                        ],
                        notes: 'A controlled fixture.',
                        resourceUrl: 'https://www.discogs.com/release/987654',
                    },
                ],
                pagination: {
                    page: 1,
                    items: 1,
                    nextPage: null,
                    nextUrl: null,
                    capped: false,
                },
                status: 'available',
                message: null,
                incomplete: false,
            });
            assert.equal(requests.length, 2);
            assert.equal(musicBrainzRequests.length, 1);
            assert.ok(
                requests.every((url) => !/key=|secret=|token=/iu.test(url)),
            );
            assert.ok(
                authHeaders.every(
                    (header) =>
                        header ===
                        'Discogs key=test-consumer-key, secret=test-consumer-secret',
                ),
            );
        },
    );
});

test('Discogs Release discovery reuses provider responses across route calls', async () => {
    await withCatalogs(
        async ({ requests, route }) => {
            const first = await route();
            assert.equal(first.status, 200);
            assert.equal(requests.length, 2);

            const second = await route();
            assert.equal(second.status, 200);
            assert.equal(requests.length, 2);
        },
        true,
        'Unique Cache Probe Album',
        456789,
    );
});

test('missing Discogs credentials are an isolated provider state', async () => {
    await withCatalogs(async ({ requests, musicBrainzRequests, route }) => {
        const response = await route();
        const body = await response.json();
        assert.equal(body.status, 'missing-credentials');
        assert.equal(body.incomplete, true);
        assert.deepEqual(body.results, []);
        assert.equal(requests.length, 0);
        assert.equal(musicBrainzRequests.length, 0);
    }, false);
});
