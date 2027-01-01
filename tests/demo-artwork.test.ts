import assert from 'node:assert/strict';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const {
    artistSourceResponse,
    artistRelations,
    artworkResponse,
    downloadDemoArtwork,
} = (await import(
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
        assert.deepEqual(result, {
            downloaded: 2,
            skipped: 0,
            missing: 0,
            failed: 0,
        });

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
        assert.deepEqual(result, {
            downloaded: 0,
            skipped: 2,
            missing: 0,
            failed: 0,
        });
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
        assert.deepEqual(result, {
            downloaded: 0,
            skipped: 0,
            missing: 0,
            failed: 2,
        });

        const online = fakeFetcher({
            [coverUrl('release-group', groupId)]: () => image(),
            [coverUrl('release', releaseId)]: () => image(),
        });
        const retry = await downloadDemoArtwork({
            dir,
            items,
            fetcher: online.fetcher,
        });
        assert.deepEqual(retry, {
            downloaded: 2,
            skipped: 0,
            missing: 0,
            failed: 0,
        });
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
        assert.deepEqual(result, {
            downloaded: 0,
            skipped: 0,
            missing: 0,
            failed: 2,
        });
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
        assert.deepEqual(result, {
            downloaded: 1,
            skipped: 0,
            missing: 0,
            failed: 0,
        });
        assert.deepEqual(asked, [artistId]);
        assert.deepEqual(
            JSON.parse(
                readFileSync(join(dir, 'artist', `${artistId}.json`), 'utf8'),
            ),
            portrait,
        );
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
        assert.deepEqual(result, {
            downloaded: 0,
            skipped: 0,
            missing: 0,
            failed: 1,
        });
        assert.deepEqual(artistRelations(dir, artistId), []);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('the mock image services answer nothing for an Artist image that is absent or unreadable', () => {
    const dir = folder();
    try {
        const status = (path: string) =>
            artistSourceResponse(dir, new URL(path, 'http://127.0.0.1:9'))
                ?.status;
        const paths = [
            '/wikidata/w/api.php?action=wbgetentities&ids=Q1',
            '/commons/w/api.php?action=query&titles=File:John_Lennon_1969.jpg',
            `/commons/files/${artistId}`,
            '/commons/files/..%2F..%2Fpackage',
        ];
        for (const path of paths) assert.equal(status(path), 404, path);
        mkdirSync(join(dir, 'artist'));
        for (const content of ['{ "data', 'null', '{}']) {
            writeFileSync(join(dir, 'artist', `${artistId}.json`), content);
            assert.deepEqual(artistRelations(dir, artistId), []);
            for (const path of paths) assert.equal(status(path), 404, path);
        }
        // Paths of the other mock services are left to them.
        assert.equal(status('/ws/2/artist'), undefined);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('the mock services know an Artist with a description, also without an image', async () => {
    const dir = folder();
    try {
        const described = {
            artistId,
            title: 'An Artist (band)',
            url: 'https://en.wikipedia.org/wiki/An_Artist_(band)',
            text: 'An introduction.',
        };
        const sources = { descriptions: [described] };
        const [relation] = artistRelations(dir, artistId, sources);
        const item = relation?.url.resource.split('/').at(-1) ?? '';
        const answer = (path: string) =>
            JSON.parse(
                String(
                    artistSourceResponse(
                        dir,
                        new URL(path, 'http://127.0.0.1:9'),
                        sources,
                    )?.body,
                ),
            );
        const entity = answer(`/wikidata/w/api.php?ids=${item}`).entities[item];
        assert.deepEqual(entity.sitelinks, {
            enwiki: { site: 'enwiki', title: described.title },
        });
        assert.equal(entity.claims.P434[0].mainsnak.datavalue.value, artistId);
        assert.equal(entity.claims.P18, undefined);
        const page = (title: string) =>
            answer(
                `/wikipedia/w/api.php?${new URLSearchParams({ titles: title })}`,
            ).query.pages[0];
        assert.deepEqual(page(described.title), {
            title: described.title,
            extract: described.text,
            canonicalurl: described.url,
        });
        assert.deepEqual(page('Other'), { title: 'Other', missing: true });
        assert.deepEqual(artistRelations(dir, groupId, sources), []);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('the mock Wikidata fails for the Artist whose image is meant to fail', () => {
    const dir = folder();
    try {
        const failing = { failingArtistId: artistId };
        const [relation] = artistRelations(dir, artistId, failing);
        assert.equal(relation?.type, 'wikidata');
        const item = relation?.url.resource.split('/').at(-1);
        const url = new URL(
            `/wikidata/w/api.php?action=wbgetentities&ids=${item}`,
            'http://127.0.0.1:9',
        );
        assert.equal(artistSourceResponse(dir, url, failing)?.status, 503);
        assert.equal(artistSourceResponse(dir, url)?.status, 404);
        // Other Artists are left alone.
        assert.deepEqual(artistRelations(dir, groupId, failing), []);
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
        assert.deepEqual(result, {
            downloaded: 0,
            skipped: 0,
            missing: 0,
            failed: 2,
        });
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('runs downloading the same covers at once all end with complete files', async () => {
    const dir = folder();
    try {
        const covers = Array.from({ length: 20 }, (_, index) => ({
            kind: 'release-group' as const,
            id: `8be564c3-dfba-440b-af8c-${String(index).padStart(12, '0')}`,
        }));
        const bytes = new Uint8Array(2 * 1024 * 1024).fill(7);
        // Large enough that one run is still writing when the next one starts.
        const run = () =>
            downloadDemoArtwork({
                dir,
                items: covers,
                fetcher: async () =>
                    new Response(bytes, {
                        headers: { 'content-type': 'image/jpeg' },
                    }),
            });
        const results = await Promise.all([run(), run(), run()]);
        for (const result of results) assert.equal(result.failed, 0);
        for (const { id } of covers) {
            const served = artworkResponse(
                dir,
                `release-group/${id}/front-250`,
            );
            assert.equal(Buffer.compare(served.body!, bytes), 0);
        }
        assert.equal(
            readdirSync(join(dir, 'release-group')).length,
            covers.length,
        );
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('a download that cannot be stored counts as failed and leaves no temp file', async () => {
    const dir = folder();
    try {
        // A folder in the way of the cover's file makes the rename fail.
        const target = join(dir, 'release-group', `${groupId}.jpg`);
        const result = await downloadDemoArtwork({
            dir,
            items: [items[0]],
            fetcher: async () => {
                mkdirSync(join(target, 'in-the-way'), { recursive: true });
                return image();
            },
        });
        assert.equal(result.failed, 1);
        assert.deepEqual(readdirSync(join(dir, 'release-group')), [
            `${groupId}.jpg`,
        ]);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('a run removes its stale temp files, not fresh ones or files of others', async () => {
    const dir = folder();
    try {
        const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
        const add = (path: string, old: boolean) => {
            const file = join(dir, path);
            writeFileSync(file, 'half');
            if (old) utimesSync(file, twoHoursAgo, twoHoursAgo);
        };
        for (const kind of ['release-group', 'release', 'artist', 'notes'])
            mkdirSync(join(dir, kind));
        const stale = [
            `release-group/${groupId}.jpg.123.0a1b2c3d.part`,
            `release/${releaseId}.png.part`,
            `artist/${artistId}.json.123.0a1b2c3d.part`,
            'missing.json.123.0a1b2c3d.part',
        ];
        const kept = [
            `release-group/${groupId}.jpg.456.0a1b2c3d.part`,
            'missing.json.456.0a1b2c3d.part',
        ];
        const foreign = [
            'film.mkv.part',
            'release/film.mkv.part',
            `release/${releaseId}.png`,
            `notes/${releaseId}.png.123.0a1b2c3d.part`,
        ];
        for (const path of stale) add(path, true);
        for (const path of kept) add(path, false);
        for (const path of foreign) add(path, true);
        const directory = `release/${groupId}.png.123.0a1b2c3d.part`;
        mkdirSync(join(dir, directory));
        utimesSync(join(dir, directory), twoHoursAgo, twoHoursAgo);

        await downloadDemoArtwork({
            dir,
            items: [],
            fetcher: fakeFetcher({}).fetcher,
        });
        for (const path of stale)
            assert.equal(existsSync(join(dir, path)), false, path);
        for (const path of [...kept, ...foreign, directory])
            assert.equal(existsSync(join(dir, path)), true, path);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

const day = 24 * 60 * 60 * 1000;
const notFound = () => new Response('', { status: 404 });

test('a cover missing at the source is fetched again only after 7 days', async () => {
    const dir = folder();
    try {
        const start = Date.UTC(2026, 0, 1);
        const messages: string[] = [];
        const run = async (at: number, route: () => Response) => {
            const { fetcher, calls } = fakeFetcher({
                [coverUrl('release-group', groupId)]: route,
            });
            const result = await downloadDemoArtwork({
                dir,
                items: [items[0]],
                fetcher,
                now: () => at,
                onProgress: (message: string) => messages.push(message),
            });
            return { result, fetched: calls.length };
        };
        const missing = { downloaded: 0, skipped: 0, missing: 1, failed: 0 };
        assert.deepEqual(await run(start, notFound), {
            result: missing,
            fetched: 1,
        });
        assert.deepEqual(await run(start + 7 * day - 1, () => image()), {
            result: missing,
            fetched: 0,
        });
        assert.match(messages.at(-1)!, /1 missing at the source/u);
        // Still missing: the 7 days start again from this try.
        assert.equal((await run(start + 7 * day, notFound)).fetched, 1);
        assert.equal((await run(start + 13 * day, () => image())).fetched, 0);
        assert.deepEqual(await run(start + 14 * day, () => image()), {
            result: { downloaded: 1, skipped: 0, missing: 0, failed: 0 },
            fetched: 1,
        });
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('two runs at once both remember the covers they found missing', async () => {
    const dir = folder();
    try {
        const first = fakeFetcher({
            [coverUrl('release', releaseId)]: notFound,
        });
        // The second run finds its cover missing while the first is running.
        const result = await downloadDemoArtwork({
            dir,
            items,
            fetcher: async (url: string) => {
                if (url === coverUrl('release-group', groupId))
                    await downloadDemoArtwork({
                        dir,
                        items: [items[1]],
                        fetcher: first.fetcher,
                    });
                return notFound();
            },
        });
        assert.equal(result.missing, 2);
        const later = fakeFetcher({});
        await downloadDemoArtwork({ dir, items, fetcher: later.fetcher });
        assert.deepEqual(later.calls, []);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('an unreadable or future-dated list of missing covers is ignored', async () => {
    const dir = folder();
    try {
        const key = `release-group/${groupId}`;
        for (const content of [
            '{ "release-gr',
            'null',
            JSON.stringify({ [key]: 'yesterday' }),
            JSON.stringify({ [key]: '2999-01-01T00:00:00.000Z' }),
        ]) {
            writeFileSync(join(dir, 'missing.json'), content);
            const { fetcher, calls } = fakeFetcher({
                [coverUrl('release-group', groupId)]: notFound,
            });
            const run = () =>
                downloadDemoArtwork({ dir, items: [items[0]], fetcher });
            await run();
            await run();
            assert.equal(calls.length, 1, content);
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

const mebibyte = 1024 * 1024;

/** A cover sent in 1 MiB pieces, which records how much of it was read. */
function streamedCover(mebibytes: number, headers: Record<string, string>) {
    const seen = { pieces: 0, cancelled: false };
    const body = new ReadableStream<Uint8Array>(
        {
            pull(controller) {
                if (seen.pieces === mebibytes) return controller.close();
                seen.pieces += 1;
                controller.enqueue(new Uint8Array(mebibyte).fill(7));
            },
            cancel() {
                seen.cancelled = true;
            },
        },
        { highWaterMark: 0 },
    );
    const response = new Response(body, {
        headers: { 'content-type': 'image/jpeg', ...headers },
    });
    return { response, seen };
}

test('a cover over 5 MiB counts as failed, is not saved and is not read to its end', async () => {
    for (const { headers, mostPieces } of [
        {
            headers: { 'content-length': String(5 * mebibyte + 1) },
            mostPieces: 0,
        },
        { headers: {}, mostPieces: 6 },
        // A length that is wrong does not get around the cap.
        { headers: { 'content-length': '10' }, mostPieces: 6 },
    ]) {
        const dir = folder();
        try {
            const { response, seen } = streamedCover(20, headers);
            const result = await downloadDemoArtwork({
                dir,
                items: [items[0]],
                fetcher: async () => response,
            });
            assert.deepEqual(result, {
                downloaded: 0,
                skipped: 0,
                missing: 0,
                failed: 1,
            });
            assert.deepEqual(readdirSync(dir), []);
            assert.ok(seen.pieces <= mostPieces, `read ${seen.pieces} MiB`);
            assert.equal(seen.cancelled, true);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    }
});

test('a cover of exactly 5 MiB is saved whole', async () => {
    const dir = folder();
    try {
        const { response } = streamedCover(5, {
            'content-length': String(5 * mebibyte),
        });
        const result = await downloadDemoArtwork({
            dir,
            items: [items[0]],
            fetcher: async () => response,
        });
        assert.equal(result.downloaded, 1);
        const served = artworkResponse(
            dir,
            `release-group/${groupId}/front-250`,
        );
        assert.equal(served.body!.length, 5 * mebibyte);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
