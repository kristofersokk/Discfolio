import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();
const { getDiscogsReleaseLinksFromMusicBrainz } =
    await import('../src/catalog/musicbrainz.ts');

test('MusicBrainz Release URL relationships retain multiple explicit Discogs Release links', async () => {
    const releaseId = '00000000-0000-4000-8000-000000000001';
    const previousUrl = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const server = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        assert.equal(url.pathname, `/ws/2/release/${releaseId}`);
        assert.equal(url.searchParams.get('inc'), 'url-rels');
        response.setHeader('Content-Type', 'application/json');
        response.end(
            JSON.stringify({
                id: releaseId,
                relations: [
                    {
                        'target-type': 'url',
                        url: {
                            resource:
                                'https://www.discogs.com/release/123-first',
                        },
                    },
                    {
                        'target-type': 'url',
                        url: {
                            resource:
                                'https://www.discogs.com/master/456-master',
                        },
                    },
                    {
                        'target-type': 'url',
                        url: {
                            resource:
                                'https://www.discogs.com/release/789-second',
                        },
                    },
                    {
                        'target-type': 'url',
                        url: { resource: 'https://example.com/release/101' },
                    },
                ],
            }),
        );
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/ws/2/`;

    try {
        const links = await getDiscogsReleaseLinksFromMusicBrainz(releaseId);
        assert.deepEqual(links, {
            releaseIds: ['123', '789'],
            ambiguous: true,
        });
    } finally {
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
        if (previousUrl === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousUrl;
    }
});
