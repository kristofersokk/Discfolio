import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { GET } from '../src/app/api/albums/search/route.ts';
import { GET as getAlbum } from '../src/app/api/albums/[id]/route.ts';

const group = (id: string, changes: Record<string, unknown> = {}) => ({
    id: `00000000-0000-0000-0000-${id.padStart(12, '0')}`,
    title: 'Kid A',
    'primary-type': 'Album',
    'first-release-date': '2000-10-02',
    'artist-credit': [{ artist: { name: 'Radiohead' } }],
    ...changes,
});

test('album search uses MusicBrainz safely and handles paging, eligibility, and throttling', async () => {
    const requests: { at: number; url: URL; userAgent: string | undefined }[] =
        [];
    let busyResponses = 0;
    let retryAfter: string | undefined;
    const server = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        requests.push({
            at: Date.now(),
            url,
            userAgent: request.headers['user-agent'],
        });
        response.setHeader('Content-Type', 'application/json');
        if (busyResponses > 0) {
            busyResponses -= 1;
            if (retryAfter) response.setHeader('Retry-After', retryAfter);
            response.writeHead(503).end('{}');
        } else if (url.searchParams.get('offset') === '25') {
            response.end(
                JSON.stringify({ count: 26, 'release-groups': [group('26')] }),
            );
        } else if (url.searchParams.get('query')?.includes('broken')) {
            response.end(JSON.stringify({ count: 1, 'release-groups': [] }));
        } else {
            const groups = [
                group('1', { count: 1, releases: [{ status: 'Official' }] }),
                group('2', {
                    count: 1,
                    releases: [{ status: 'Pseudo-Release' }],
                }),
                group('3', {
                    count: 2,
                    releases: [{ status: 'Pseudo-Release' }],
                }),
                group('4', { count: 1, releases: [{ status: null }] }),
                group('5', { count: 1, releases: [{ status: 'Bootleg' }] }),
                group('6', { 'primary-type': 'EP' }),
                ...Array.from({ length: 19 }, (_, index) =>
                    group(String(index + 7)),
                ),
            ];
            response.end(
                JSON.stringify({ count: 26, 'release-groups': groups }),
            );
        }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const previous = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/ws/2/`;

    try {
        const invalid = await GET(
            new Request('http://localhost/api/albums/search?q=x&offset=-1'),
        );
        assert.equal(invalid.status, 400);
        for (const query of [
            'q=%20%20',
            'q=x&offset=2.5',
            'q=x&offset=9007199254740992',
            `q=${'x'.repeat(201)}`,
        ]) {
            const response = await GET(
                new Request(`http://localhost/api/albums/search?${query}`),
            );
            assert.equal(response.status, 400);
            assert.equal(typeof (await response.json()).error, 'string');
        }
        const invalidAlbum = await getAlbum(
            new Request('http://localhost/api/albums/not-an-id'),
            { params: Promise.resolve({ id: 'not-an-id' }) },
        );
        assert.equal(invalidAlbum.status, 400);
        assert.equal(requests.length, 0);

        const first = await GET(
            new Request('http://localhost/api/albums/search?q=radio%20kid'),
        );
        assert.equal(first.status, 200);
        const firstPage = await first.json();
        assert.equal(firstPage.nextOffset, 25);
        assert.equal(firstPage.albums.length, 23);
        assert.deepEqual(
            firstPage.albums
                .slice(0, 4)
                .map((album: { id: string }) => album.id.slice(-1)),
            ['1', '3', '4', '5'],
        );
        assert.deepEqual(firstPage.albums[0], {
            id: group('1').id,
            title: 'Kid A',
            artist: 'Radiohead',
            year: '2000',
        });
        assert.match(
            requests[0]?.userAgent ?? '',
            /Discfolio\/0\.1\.0.*github\.com/,
        );
        assert.equal(
            requests[0]?.url.searchParams.get('query'),
            'primarytype:album AND (artist:radio* OR releasegroup:radio*) AND (artist:kid* OR releasegroup:kid*)',
        );

        const [next, advanced] = await Promise.all([
            GET(
                new Request(
                    'http://localhost/api/albums/search?q=kid%20radio&offset=25',
                ),
            ),
            GET(
                new Request(
                    'http://localhost/api/albums/search?artist=radio&album=kid%2B',
                ),
            ),
        ]);
        assert.equal((await next.json()).nextOffset, null);
        assert.equal(advanced.status, 200);
        assert.equal(
            requests[1]?.url.searchParams.get('query'),
            'primarytype:album AND (artist:kid* OR releasegroup:kid*) AND (artist:radio* OR releasegroup:radio*)',
        );
        assert.equal(
            requests[2]?.url.searchParams.get('query'),
            'primarytype:album AND (artist:radio*) AND (releasegroup:kid\\+*)',
        );

        const incomplete = await GET(
            new Request('http://localhost/api/albums/search?q=broken'),
        );
        assert.equal(incomplete.status, 502);
        assert.match((await incomplete.json()).error, /incomplete/i);

        busyResponses = 2;
        const recovered = await GET(
            new Request('http://localhost/api/albums/search?q=radio'),
        );
        assert.equal(recovered.status, 200);
        assert.ok(requests.at(-1)!.at - requests.at(-2)!.at >= 1900);
        for (let index = 1; index < requests.length; index += 1) {
            assert.ok(requests[index]!.at - requests[index - 1]!.at >= 950);
        }

        busyResponses = 1;
        retryAfter = '60';
        const limited = await GET(
            new Request('http://localhost/api/albums/search?q=radio'),
        );
        assert.equal(limited.status, 503);
        assert.match((await limited.json()).error, /retry/i);
        const requestCount = requests.length;
        const premature = await GET(
            new Request('http://localhost/api/albums/search?q=radio'),
        );
        assert.equal(premature.status, 503);
        assert.equal(requests.length, requestCount);
    } finally {
        if (previous === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previous;
        server.close();
        await once(server, 'close');
    }
});
