import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { GET } = await import('@/app/api/releases/[id]/discogs-links/route');

test('MusicBrainz Release links fetch and retain ambiguous Discogs Releases', async () => {
    const musicBrainzReleaseId = '00000000-0000-4000-8000-000000000001';
    const discogsReleaseIds = ['123', '789', '456', '234', '567', '890'];
    const previousKey = process.env.DISCOGS_CONSUMER_KEY;
    const previousSecret = process.env.DISCOGS_CONSUMER_SECRET;
    const previousMbUrl = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const previousFetch = globalThis.fetch;
    const requestedUrls: string[] = [];
    const discogsAuthorizationHeaders: string[] = [];
    process.env.DISCOGS_CONSUMER_KEY = 'test-consumer-key';
    process.env.DISCOGS_CONSUMER_SECRET = 'test-consumer-secret';
    process.env.DISCFOLIO_MUSICBRAINZ_URL = 'https://musicbrainz.test/ws/2/';
    globalThis.fetch = async (input, init) => {
        const url = new URL(
            input instanceof Request ? input.url : input.toString(),
        );
        requestedUrls.push(url.toString());
        if (url.origin === 'https://musicbrainz.test')
            return Response.json({
                id: musicBrainzReleaseId,
                relations: discogsReleaseIds.map((id) => ({
                    'target-type': 'url',
                    url: { resource: `https://www.discogs.com/release/${id}` },
                })),
            });
        if (url.origin === 'https://api.discogs.com') {
            discogsAuthorizationHeaders.push(
                new Headers(init?.headers).get('authorization') ?? '',
            );
            return Response.json({
                id: Number(url.pathname.split('/').at(-1)),
                title: `Pressing ${url.pathname.split('/').at(-1)}`,
            });
        }
        throw new Error('Unexpected request.');
    };

    try {
        const response = await GET(
            new Request(
                `http://localhost/api/releases/${musicBrainzReleaseId}/discogs-links`,
            ),
            { params: Promise.resolve({ id: musicBrainzReleaseId }) },
        );
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        const body = await response.json();
        assert.deepEqual(body.releaseIds, discogsReleaseIds);
        assert.equal(body.ambiguous, true);
        assert.deepEqual(
            body.releases.map((release: { id: string }) => release.id),
            discogsReleaseIds,
        );
        assert.equal(body.status, 'available');
        assert.equal(body.incomplete, false);
        assert.equal(requestedUrls.length, discogsReleaseIds.length + 1);
        assert.ok(
            requestedUrls.includes(
                'https://musicbrainz.test/ws/2/release/' +
                    `${musicBrainzReleaseId}?fmt=json&inc=url-rels`,
            ),
        );
        assert.deepEqual(
            requestedUrls
                .filter((url) => url.startsWith('https://api.discogs.com/'))
                .map((url) => new URL(url).pathname.split('/').at(-1)),
            discogsReleaseIds,
        );
        assert.deepEqual(discogsAuthorizationHeaders, [
            'Discogs key=test-consumer-key, secret=test-consumer-secret',
            'Discogs key=test-consumer-key, secret=test-consumer-secret',
            'Discogs key=test-consumer-key, secret=test-consumer-secret',
            'Discogs key=test-consumer-key, secret=test-consumer-secret',
            'Discogs key=test-consumer-key, secret=test-consumer-secret',
            'Discogs key=test-consumer-key, secret=test-consumer-secret',
        ]);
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
});
