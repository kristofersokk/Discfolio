import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const { artworkResponse, downloadDemoArtwork } = (await import(
    new URL('../scripts/demo-artwork.mjs', import.meta.url).href
)) as typeof import('../scripts/demo-artwork.mjs');

const groupId = '8be564c3-dfba-440b-af8c-4ffbceeef45e';
const releaseId = 'fc3e8983-1f51-4c80-b2b5-146bf2162dc2';
const artistId = '4d5447d7-c61c-4120-ba1b-d7f471d385b9';
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

function folder() {
    return mkdtempSync(join(tmpdir(), 'discfolio-demo-artwork-test-'));
}

function image(type = 'image/jpeg') {
    return new Response(jpeg, { headers: { 'content-type': type } });
}

/** A fetcher that serves canned responses by URL and records the calls. */
function fakeFetcher(routes: Record<string, () => Response>) {
    const calls: string[] = [];
    const fetcher = async (url: string) => {
        calls.push(url);
        const route = routes[url];
        if (!route) throw new Error('offline');
        return route();
    };
    return { fetcher, calls };
}

const coverUrl = (kind: string, id: string) =>
    `https://coverartarchive.org/${kind}/${id}/front-250`;
const items = [
    { kind: 'release-group', id: groupId },
    { kind: 'release', id: releaseId },
] as const;

test('downloads covers into the folder and serves them from there', async () => {
    const dir = folder();
    try {
        const { fetcher } = fakeFetcher({
            [coverUrl('release-group', groupId)]: () => image(),
            [coverUrl('release', releaseId)]: () => image('image/png'),
        });
        const result = await downloadDemoArtwork({ dir, items, fetcher });
        assert.deepEqual(result, { downloaded: 2, skipped: 0, failed: 0 });

        const served = artworkResponse(
            dir,
            `release-group/${groupId}/front-250`,
        );
        assert.equal(served.status, 200);
        assert.equal(served.contentType, 'image/jpeg');
        assert.deepEqual(new Uint8Array(served.body!), jpeg);
        const png = artworkResponse(dir, `release/${releaseId}/front-250`);
        assert.equal(png.contentType, 'image/png');
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('serves a 404 for artwork that is not downloaded or not an artwork path', () => {
    const dir = folder();
    try {
        assert.equal(
            artworkResponse(dir, `release-group/${groupId}/front-250`).status,
            404,
        );
        assert.equal(artworkResponse(dir, '../../etc/passwd').status, 404);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('reuses existing files without fetching them again', async () => {
    const dir = folder();
    try {
        const first = fakeFetcher({
            [coverUrl('release-group', groupId)]: () => image(),
            [coverUrl('release', releaseId)]: () => image(),
        });
        await downloadDemoArtwork({ dir, items, fetcher: first.fetcher });
        const second = fakeFetcher({});
        const result = await downloadDemoArtwork({
            dir,
            items,
            fetcher: second.fetcher,
        });
        assert.deepEqual(result, { downloaded: 0, skipped: 2, failed: 0 });
        assert.deepEqual(second.calls, []);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('offline never throws; failed items are retried on the next run', async () => {
    const dir = folder();
    try {
        const offline = fakeFetcher({});
        const result = await downloadDemoArtwork({
            dir,
            items,
            fetcher: offline.fetcher,
        });
        assert.deepEqual(result, { downloaded: 0, skipped: 0, failed: 2 });

        const online = fakeFetcher({
            [coverUrl('release-group', groupId)]: () => image(),
            [coverUrl('release', releaseId)]: () => image(),
        });
        const retry = await downloadDemoArtwork({
            dir,
            items,
            fetcher: online.fetcher,
        });
        assert.deepEqual(retry, { downloaded: 2, skipped: 0, failed: 0 });
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('a non-image or error response is a failure and leaves no file', async () => {
    const dir = folder();
    try {
        const { fetcher } = fakeFetcher({
            [coverUrl('release-group', groupId)]: () =>
                new Response('<html>', {
                    headers: { 'content-type': 'text/html' },
                }),
            [coverUrl('release', releaseId)]: () =>
                new Response('', { status: 503 }),
        });
        const result = await downloadDemoArtwork({ dir, items, fetcher });
        assert.deepEqual(result, { downloaded: 0, skipped: 0, failed: 2 });
        assert.equal(existsSync(join(dir, 'release-group')), false);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

const portrait = {
    contentType: 'image/jpeg',
    data: Buffer.from(jpeg).toString('base64'),
    credit: 'Jane Photographer',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:John_Lennon_1969.jpg',
};

test('stores an Artist portrait the app verified, with its real credit and licence', async () => {
    const dir = folder();
    try {
        const asked: string[] = [];
        const result = await downloadDemoArtwork({
            dir,
            items: [{ kind: 'artist', id: artistId }],
            fetcher: fakeFetcher({}).fetcher,
            loadArtistImage: async (id: string) => {
                asked.push(id);
                return portrait;
            },
        });
        assert.deepEqual(result, { downloaded: 1, skipped: 0, failed: 0 });
        assert.deepEqual(asked, [artistId]);
        const served = artworkResponse(dir, `artist/${artistId}/image`);
        assert.equal(served.status, 200);
        assert.equal(served.contentType, 'application/json');
        assert.deepEqual(JSON.parse(served.body!.toString('utf8')), portrait);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('an Artist with no verified portrait gets no file', async () => {
    const dir = folder();
    try {
        const result = await downloadDemoArtwork({
            dir,
            items: [{ kind: 'artist', id: artistId }],
            fetcher: fakeFetcher({}).fetcher,
            loadArtistImage: async () => null,
        });
        assert.deepEqual(result, { downloaded: 0, skipped: 0, failed: 1 });
        assert.equal(
            artworkResponse(dir, `artist/${artistId}/image`).status,
            404,
        );
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('stops asking for portraits once the catalog refuses a request', async () => {
    const dir = folder();
    try {
        const asked: string[] = [];
        const result = await downloadDemoArtwork({
            dir,
            items: [
                { kind: 'artist', id: artistId },
                { kind: 'artist', id: groupId },
            ],
            fetcher: fakeFetcher({}).fetcher,
            loadArtistImage: async (id: string) => {
                asked.push(id);
                throw new Error('MusicBrainz is busy');
            },
        });
        assert.deepEqual(asked, [artistId]);
        assert.deepEqual(result, { downloaded: 0, skipped: 0, failed: 2 });
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
