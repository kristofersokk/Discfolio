import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { searchDiscogsArtists } = await import('../src/catalog/discogs.ts');

test('Discogs artist search authenticates and returns the Raye result', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    let requestUrl: URL | undefined;
    let requestHeaders: Headers | undefined;

    try {
        const page = await searchDiscogsArtists('Raye', {
            fetchImpl: async (input, init) => {
                const request = new Request(input, init);
                requestUrl = new URL(request.url);
                requestHeaders = request.headers;
                return Response.json({
                    pagination: {
                        page: 1,
                        pages: 1,
                        items: 1,
                        per_page: 50,
                    },
                    results: [
                        {
                            id: 1410750,
                            type: 'artist',
                            title: 'Raye (3)',
                            resource_url:
                                'https://api.discogs.com/artists/1410750',
                            uri: '/artist/1410750-Raye-3',
                        },
                    ],
                });
            },
        });

        assert.deepEqual(page.artists, [
            {
                id: 1410750,
                name: 'Raye (3)',
                resourceUrl: 'https://api.discogs.com/artists/1410750',
                uri: '/artist/1410750-Raye-3',
            },
        ]);
        assert.equal(
            requestUrl?.toString(),
            'https://api.discogs.com/database/search?q=Raye&type=artist&page=1&per_page=50',
        );
        assert.equal(
            requestHeaders?.get('authorization'),
            'Discogs key=test-consumer-key, secret=test-consumer-secret',
        );
        assert.equal(
            requestHeaders?.get('user-agent'),
            'Discfolio/0.1.0 (+https://github.com/kristofersokk/Discfolio)',
        );
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});

test('Discogs artist search stops clearly when credentials are missing', async () => {
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    delete process.env.DISCOGS_CONSUMER_KEY;
    delete process.env.DISCOGS_CONSUMER_SECRET;
    let requestStarted = false;

    try {
        await assert.rejects(
            searchDiscogsArtists('Raye', {
                fetchImpl: async () => {
                    requestStarted = true;
                    return Response.json({});
                },
            }),
            (error: unknown) =>
                error instanceof Error &&
                error.message === 'Discogs credentials are not configured.',
        );
        assert.equal(requestStarted, false);
    } finally {
        if (previousKey === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
        else process.env.DISCOGS_CONSUMER_KEY = previousKey;
        if (previousSecret === undefined)
            delete process.env.DISCOGS_CONSUMER_SECRET;
        else process.env.DISCOGS_CONSUMER_SECRET = previousSecret;
    }
});
