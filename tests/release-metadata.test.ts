import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { register } from 'tsx/esm/api';

register();

const { GET, PUT } = await import('@/app/api/albums/[id]/releases/route');
const { createDatabaseConfig } = await import('@/db/config');
const { refreshSavedAlbum } = await import('@/library/refresh');
const { changeLibrary } = await import('@/library/store');

type Json = Record<string, unknown>;

// Recorded from
// /ws/2/release?release-group=ae1ff272-3682-4e39-8f9b-2a9eb30eddc3&inc=recordings+media+labels+artist-credits+release-groups
// and trimmed: the five Releases of RAYE's THIS MUSIC MAY CONTAIN HOPE.
const hopeReleases: { releases: Json[] } = JSON.parse(
    readFileSync(
        join(
            import.meta.dirname,
            'fixtures',
            'musicbrainz',
            'this-music-may-contain-hope-releases.json',
        ),
        'utf8',
    ),
);
const hopeId = 'ae1ff272-3682-4e39-8f9b-2a9eb30eddc3';
const marigoldVinyl = 'ef2dba2a-e41f-4ba3-bff8-8287534facf0';
const hopeCd = 'f7d8f88a-752d-4a93-b5d1-520018ba8891';

function releaseGroup(id: string): Json {
    return {
        id,
        title: 'THIS MUSIC MAY CONTAIN HOPE.',
        'primary-type': 'Album',
        'first-release-date': '2026-03-27',
        'artist-credit': [
            {
                name: 'RAYE',
                joinphrase: '',
                artist: {
                    id: '8be564c3-dfba-440b-af8c-4ffbceeef45e',
                    name: 'RAYE',
                },
            },
        ],
    };
}

function browse(releases: Json[]): Json {
    return {
        'release-count': releases.length,
        'release-offset': 0,
        releases,
    };
}

function hopeRelease(id: string): Json {
    const release = hopeReleases.releases.find((item) => item.id === id);
    assert.ok(release);
    return structuredClone(release);
}

/**
 * Serves the Release Group lookup and answers every other request, the
 * Release browse among them, with `releases()`; `null` is an outage.
 */
async function withCatalog(
    t: TestContext,
    releases: () => Json | null,
): Promise<{
    albumId: string;
    url: string;
    context: { params: Promise<{ id: string }> };
    requests: URL[];
    fingerprints: () => Promise<Map<string, string[] | null>>;
    correct: (releaseId: string, fields: Json) => Promise<void>;
}> {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'release-metadata-'),
    );
    const requests: URL[] = [];
    const catalog = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        requests.push(url);
        const body = url.pathname.startsWith('/release-group/')
            ? releaseGroup(hopeId)
            : releases();
        if (body === null) {
            response.writeHead(500).end();
            return;
        }
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(body));
    });
    catalog.listen(0, '127.0.0.1');
    await once(catalog, 'listening');
    const address = catalog.address();
    assert.ok(address && typeof address !== 'string');
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
    t.after(async () => {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        if (previousCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
        await new Promise<void>((resolve, reject) =>
            catalog.close((error) => (error ? reject(error) : resolve())),
        );
        rmSync(directory, { recursive: true, force: true });
    });
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    try {
        await orm.migrator.up();
    } finally {
        await orm.close();
    }
    return {
        albumId: hopeId,
        url: `http://localhost/api/albums/${hopeId}/releases`,
        context: { params: Promise.resolve({ id: hopeId }) },
        requests,
        fingerprints: async () => {
            const db = await MikroORM.init(createDatabaseConfig(directory));
            try {
                const rows: {
                    id: string;
                    tracklist_fingerprint: string | null;
                }[] = await db.em
                    .getConnection()
                    .execute(
                        'select id, tracklist_fingerprint from catalog_releases',
                    );
                return new Map(
                    rows.map((row) => [
                        row.id,
                        row.tracklist_fingerprint === null
                            ? null
                            : JSON.parse(row.tracklist_fingerprint),
                    ]),
                );
            } finally {
                await db.close();
            }
        },
        // Collector corrections are stored as the `user` source.
        correct: async (releaseId, fields) => {
            const db = await MikroORM.init(createDatabaseConfig(directory));
            try {
                const connection = db.em.getConnection();
                const [row]: { metadata_values: string }[] =
                    await connection.execute(
                        'select metadata_values from catalog_releases where id = ?',
                        [releaseId],
                    );
                assert.ok(row);
                const values = JSON.parse(row.metadata_values);
                for (const [field, value] of Object.entries(fields))
                    values[field] = { ...values[field], user: value };
                await connection.execute(
                    'update catalog_releases set metadata_values = ? where id = ?',
                    [JSON.stringify(values), releaseId],
                );
            } finally {
                await db.close();
            }
        },
    };
}

async function cachedReleases(catalog: {
    url: string;
    context: { params: Promise<{ id: string }> };
}): Promise<Json[]> {
    const response = await GET(new Request(catalog.url), catalog.context);
    assert.equal(response.status, 200);
    return (await response.json()).releases;
}

/** Refreshes the saved Album's metadata, then its first page of Releases. */
async function refreshReleases(albumId: string) {
    const started = await refreshSavedAlbum(albumId);
    assert.ok(started.next);
    return refreshSavedAlbum(albumId, {
        phase: 'releases',
        token: started.next.token,
        offset: 0,
        incomplete: false,
    });
}

function byId(releases: Json[], id: string): Json {
    const release = releases.find((item) => item.id === id);
    assert.ok(release, `Release ${id} is listed`);
    return release;
}

test('Release discovery browses the Release Group with recordings, media, labels and artist credits', async (t) => {
    const catalog = await withCatalog(t, () => browse(hopeReleases.releases));
    const response = await PUT(
        new Request(catalog.url, { method: 'PUT' }),
        catalog.context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    const browsed = catalog.requests.filter(
        (url) => url.pathname === '/release',
    );
    assert.equal(browsed.length, 1);
    const [request] = browsed;
    assert.ok(request);
    assert.equal(request.searchParams.get('release-group'), hopeId);
    assert.equal(request.searchParams.get('limit'), '100');
    assert.equal(request.searchParams.get('offset'), '0');
    assert.equal(request.searchParams.has('query'), false);
    assert.deepEqual(
        request.searchParams.get('inc')?.split(' ').sort(),
        [
            'artist-credits',
            'labels',
            'media',
            'recordings',
            'release-groups',
        ].sort(),
    );
});

test('the five Releases of THIS MUSIC MAY CONTAIN HOPE. are stored with their discs, track counts and one fingerprint', async (t) => {
    const catalog = await withCatalog(t, () => browse(hopeReleases.releases));
    const response = await PUT(
        new Request(catalog.url, { method: 'PUT' }),
        catalog.context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    const releases = await cachedReleases(catalog);
    assert.equal(releases.length, 5);

    const vinyl = byId(releases, marigoldVinyl);
    assert.deepEqual(vinyl.discs, [
        {
            position: 1,
            format: '12" Vinyl',
            title: 'Act I (Autumn) / Act II (Winter)',
            trackCount: 8,
        },
        {
            position: 2,
            format: '12" Vinyl',
            title: 'Act III (Spring) / Act IV (Summer)',
            trackCount: 9,
        },
    ]);
    assert.equal(vinyl.trackCount, 17);
    assert.deepEqual(
        {
            discs: (vinyl.metadataSources as Json).discs,
            trackCount: (vinyl.metadataSources as Json).trackCount,
        },
        { discs: 'musicbrainz', trackCount: 'musicbrainz' },
    );
    assert.deepEqual(byId(releases, hopeCd).discs, [
        { position: 1, format: 'CD', title: null, trackCount: 17 },
    ]);
    assert.equal(byId(releases, hopeCd).trackCount, 17);

    const fingerprints = await catalog.fingerprints();
    assert.equal(fingerprints.size, 5);
    const [first, ...others] = [...fingerprints.values()];
    assert.ok(first);
    assert.equal(first.length, 17);
    assert.deepEqual(first, first.toSorted());
    assert.ok(first.includes('87f2c4a5-38f0-4696-a209-9859c834b60e'));
    for (const other of others) assert.deepEqual(other, first);
});

test('a Release without tracks has no fingerprint and unknown track counts', async (t) => {
    const withoutTracks = hopeRelease(marigoldVinyl);
    withoutTracks.media = (withoutTracks.media as Json[]).map((medium) => ({
        ...medium,
        'track-count': 0,
        tracks: [],
    }));
    const withoutMedia = { ...hopeRelease(hopeCd), media: [] };
    const catalog = await withCatalog(t, () =>
        browse([withoutTracks, withoutMedia]),
    );
    const response = await PUT(
        new Request(catalog.url, { method: 'PUT' }),
        catalog.context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    const releases = await cachedReleases(catalog);

    const vinyl = byId(releases, marigoldVinyl);
    assert.deepEqual(vinyl.discs, [
        {
            position: 1,
            format: '12" Vinyl',
            title: 'Act I (Autumn) / Act II (Winter)',
            trackCount: null,
        },
        {
            position: 2,
            format: '12" Vinyl',
            title: 'Act III (Spring) / Act IV (Summer)',
            trackCount: null,
        },
    ]);
    assert.equal(vinyl.trackCount, null);
    const cd = byId(releases, hopeCd);
    assert.equal(cd.discs, null);
    assert.equal(cd.trackCount, null);

    const fingerprints = await catalog.fingerprints();
    assert.equal(fingerprints.get(marigoldVinyl), null);
    assert.equal(fingerprints.get(hopeCd), null);
});

test('a Release browse missing an included field is an error and erases nothing', async (t) => {
    let releases: Json[] = hopeReleases.releases;
    const catalog = await withCatalog(t, () => browse(releases));
    assert.equal(
        (
            await PUT(
                new Request(catalog.url, { method: 'PUT' }),
                catalog.context,
            )
        ).status,
        200,
    );
    const before = await cachedReleases(catalog);
    const fingerprintsBefore = await catalog.fingerprints();
    t.mock.method(console, 'error', () => undefined);
    t.mock.method(console, 'warn', () => undefined);

    for (const field of ['media', 'label-info', 'artist-credit']) {
        releases = hopeReleases.releases.map((release) => {
            const { [field]: _omitted, ...rest } = release;
            return rest;
        });
        const response = await PUT(
            new Request(catalog.url, { method: 'PUT' }),
            catalog.context,
        );
        assert.equal(response.status, 502, field);
        assert.deepEqual(await cachedReleases(catalog), before, field);
        assert.deepEqual(await catalog.fingerprints(), fingerprintsBefore);
    }

    releases = hopeReleases.releases.map((release) => ({
        ...release,
        media: (release.media as Json[]).map((medium) => {
            const { tracks: _omitted, ...rest } = medium;
            return rest;
        }),
    }));
    const response = await PUT(
        new Request(catalog.url, { method: 'PUT' }),
        catalog.context,
    );
    assert.equal(response.status, 502, 'tracks');
    assert.deepEqual(await cachedReleases(catalog), before);
    assert.deepEqual(await catalog.fingerprints(), fingerprintsBefore);
});

test('a failed refresh keeps the stored discs, track counts and fingerprint', async (t) => {
    let offline = false;
    const catalog = await withCatalog(t, () =>
        offline ? null : browse(hopeReleases.releases),
    );
    await changeLibrary(catalog.albumId, { mode: 'add', formats: ['vinyl'] });
    await refreshReleases(catalog.albumId);
    const before = await cachedReleases(catalog);
    assert.equal(byId(before, marigoldVinyl).trackCount, 17);
    const fingerprintsBefore = await catalog.fingerprints();

    offline = true;
    t.mock.method(console, 'error', () => undefined);
    await assert.rejects(refreshReleases(catalog.albumId));
    assert.deepEqual(await cachedReleases(catalog), before);
    assert.deepEqual(await catalog.fingerprints(), fingerprintsBefore);
});

test('collector corrections to discs and track counts survive a refresh', async (t) => {
    const catalog = await withCatalog(t, () => browse(hopeReleases.releases));
    await changeLibrary(catalog.albumId, { mode: 'add', formats: ['vinyl'] });
    assert.equal(
        (
            await PUT(
                new Request(catalog.url, { method: 'PUT' }),
                catalog.context,
            )
        ).status,
        200,
    );
    const corrected = [
        { position: 1, format: '12" Vinyl', title: 'Side A/B', trackCount: 9 },
        { position: 2, format: '12" Vinyl', title: 'Side C/D', trackCount: 9 },
    ];
    await catalog.correct(marigoldVinyl, { discs: corrected, trackCount: 18 });

    await refreshReleases(catalog.albumId);
    const vinyl = byId(await cachedReleases(catalog), marigoldVinyl);
    assert.deepEqual(vinyl.discs, corrected);
    assert.equal(vinyl.trackCount, 18);
    assert.deepEqual(
        {
            discs: (vinyl.metadataSources as Json).discs,
            trackCount: (vinyl.metadataSources as Json).trackCount,
        },
        { discs: 'user', trackCount: 'user' },
    );
    const values = vinyl.metadataValues as Record<string, Json>;
    assert.equal(values.trackCount?.musicbrainz, 17);
    assert.equal(values.trackCount?.user, 18);
});

test('a refresh that lists a disc without tracks keeps the stored discs, total and fingerprint together', async (t) => {
    let releases: Json[] = [hopeRelease(marigoldVinyl)];
    const catalog = await withCatalog(t, () => browse(releases));
    await changeLibrary(catalog.albumId, { mode: 'add', formats: ['vinyl'] });
    await refreshReleases(catalog.albumId);
    const before = byId(await cachedReleases(catalog), marigoldVinyl);
    const fingerprintBefore = (await catalog.fingerprints()).get(marigoldVinyl);

    const withBonusDisc = hopeRelease(marigoldVinyl);
    withBonusDisc.media = [
        ...(withBonusDisc.media as Json[]),
        { position: 3, format: '7" Vinyl', title: '', tracks: [] },
    ];
    releases = [withBonusDisc];
    await refreshReleases(catalog.albumId);
    const after = byId(await cachedReleases(catalog), marigoldVinyl);
    assert.deepEqual(after.discs, before.discs);
    assert.equal(after.trackCount, 17);
    assert.deepEqual(
        (await catalog.fingerprints()).get(marigoldVinyl),
        fingerprintBefore,
    );
});

test('pregap and data tracks count towards the track count and the fingerprint', async (t) => {
    const hidden = '00000000-0000-4000-8000-00000000a001';
    const data = '00000000-0000-4000-8000-00000000a002';
    const cd = hopeRelease(hopeCd);
    const [medium] = cd.media as Json[];
    assert.ok(medium);
    medium.pregap = { position: 0, recording: { id: hidden } };
    medium['data-tracks'] = [{ position: 18, recording: { id: data } }];
    const catalog = await withCatalog(t, () =>
        browse([cd, hopeRelease(marigoldVinyl)]),
    );
    assert.equal(
        (
            await PUT(
                new Request(catalog.url, { method: 'PUT' }),
                catalog.context,
            )
        ).status,
        200,
    );
    const stored = byId(await cachedReleases(catalog), hopeCd);
    assert.equal(stored.trackCount, 19);
    assert.deepEqual(stored.discs, [
        { position: 1, format: 'CD', title: null, trackCount: 19 },
    ]);
    const fingerprints = await catalog.fingerprints();
    const fingerprint = fingerprints.get(hopeCd);
    assert.ok(fingerprint);
    assert.equal(fingerprint.length, 19);
    assert.ok(fingerprint.includes(hidden) && fingerprint.includes(data));
    assert.notDeepEqual(fingerprint, fingerprints.get(marigoldVinyl));
});
