import './support/no-request-spacing.ts';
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
const { saveEditionSelections } = await import('@/library/selections');
const { madeFrom } = await import('./support/made-from.ts');

/** Saves the Album to the Library before its Releases are discovered. */
async function saveAlbum(albumId: string) {
    await saveEditionSelections(albumId, {
        list: 'library',
        madeFrom: await madeFrom(albumId),
        confirmedCopyIds: [],
        removeReleaseIds: [],
        album: {
            id: albumId,
            title: 'THIS MUSIC MAY CONTAIN HOPE.',
            artist: 'RAYE',
            year: '2026',
            credits: [],
        },
        selections: [
            {
                editionId: null,
                formats: ['vinyl'],
                releaseIds: [],
                removeWishReleaseIds: [],
            },
        ],
    });
}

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
 * Serves the Release Group lookup with `group()` and answers every other
 * request, the Release browse among them, with `releases()`; `null` is an
 * outage.
 */
async function withCatalog(
    t: TestContext,
    releases: () => Json | null,
    group: () => Json = () => releaseGroup(hopeId),
): Promise<{
    albumId: string;
    url: string;
    context: { params: Promise<{ id: string }> };
    requests: URL[];
    fingerprints: () => Promise<Map<string, string[] | null>>;
    correct: (releaseId: string, fields: Json) => Promise<void>;
    execute: (sql: string, params: unknown[]) => Promise<Json[]>;
}> {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'release-metadata-'),
    );
    const requests: URL[] = [];
    const catalog = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        requests.push(url);
        const body = url.pathname.startsWith('/release-group/')
            ? group()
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
        execute: async (sql, params) => {
            const db = await MikroORM.init(createDatabaseConfig(directory));
            try {
                return await db.em.getConnection().execute(sql, params);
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
        retryable: false,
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
    await saveAlbum(catalog.albumId);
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
    await saveAlbum(catalog.albumId);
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
    await saveAlbum(catalog.albumId);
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

test('a multi-disc vinyl Release is stored with its Packaging, disambiguation, barcode, labels, release events, status and data quality', async (t) => {
    const vinyl = hopeRelease(marigoldVinyl);
    vinyl['release-events'] = [
        ...(vinyl['release-events'] as Json[]),
        {
            date: '2026-04-03',
            area: {
                id: '8a754a16-0027-3a29-b6d7-2b40ea0481ed',
                name: 'United Kingdom',
                'iso-3166-1-codes': ['GB'],
            },
        },
        { date: '2026', area: null },
    ];
    vinyl['label-info'] = [
        ...(vinyl['label-info'] as Json[]),
        { 'catalog-number': '5021732', label: null },
    ];
    const catalog = await withCatalog(t, () =>
        browse([vinyl, hopeRelease(hopeCd)]),
    );
    const response = await PUT(
        new Request(catalog.url, { method: 'PUT' }),
        catalog.context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    const stored = byId(await cachedReleases(catalog), marigoldVinyl);
    assert.equal(stored.packaging, 'Gatefold Cover');
    assert.equal(stored.disambiguation, 'marigold yellow vinyl');
    assert.equal(stored.barcode, '199806983331');
    assert.deepEqual(stored.labels, [
        {
            id: 'c4f89a2b-8b94-4557-947a-75dc25b0a655',
            name: 'Human Re Sources',
            catalogNumber: 'TMMCHLP01',
        },
        { id: null, name: null, catalogNumber: '5021732' },
    ]);
    assert.deepEqual(stored.releaseEvents, [
        { country: 'XE', date: '2026-03-27' },
        { country: 'GB', date: '2026-04-03' },
        { country: null, date: '2026' },
    ]);
    assert.equal(stored.status, 'Official');
    assert.equal(stored.quality, 'normal');
    const sources = stored.metadataSources as Json;
    for (const field of [
        'packaging',
        'disambiguation',
        'barcode',
        'labels',
        'releaseEvents',
        'status',
        'quality',
    ])
        assert.equal(sources[field], 'musicbrainz', field);

    // MusicBrainz sends an empty disambiguation for a Release without one.
    const cd = byId(await cachedReleases(catalog), hopeCd);
    assert.equal(cd.disambiguation, null);
    assert.equal(cd.packaging, 'Jewel Case');
});

const identificationFields = [
    'packaging',
    'disambiguation',
    'barcode',
    'labels',
    'releaseEvents',
    'status',
    'quality',
] as const;

test('a failed refresh keeps the stored identification details', async (t) => {
    let offline = false;
    const catalog = await withCatalog(t, () =>
        offline ? null : browse([hopeRelease(marigoldVinyl)]),
    );
    await saveAlbum(catalog.albumId);
    await refreshReleases(catalog.albumId);
    const before = byId(await cachedReleases(catalog), marigoldVinyl);
    assert.equal(before.packaging, 'Gatefold Cover');

    offline = true;
    t.mock.method(console, 'error', () => undefined);
    await assert.rejects(refreshReleases(catalog.albumId));
    const after = byId(await cachedReleases(catalog), marigoldVinyl);
    for (const field of identificationFields)
        assert.deepEqual(after[field], before[field], field);
});

test('a refresh without identification details keeps the stored ones and takes changed ones', async (t) => {
    let release = hopeRelease(marigoldVinyl);
    const catalog = await withCatalog(t, () => browse([release]));
    await saveAlbum(catalog.albumId);
    await refreshReleases(catalog.albumId);
    const before = byId(await cachedReleases(catalog), marigoldVinyl);

    release = {
        ...hopeRelease(marigoldVinyl),
        packaging: null,
        disambiguation: '',
        barcode: null,
        'label-info': [],
        'release-events': [],
        quality: undefined,
    };
    await refreshReleases(catalog.albumId);
    const after = byId(await cachedReleases(catalog), marigoldVinyl);
    for (const field of identificationFields)
        assert.deepEqual(after[field], before[field], field);

    release = {
        ...hopeRelease(marigoldVinyl),
        packaging: 'Box',
        quality: 'high',
    };
    await refreshReleases(catalog.albumId);
    const changed = byId(await cachedReleases(catalog), marigoldVinyl);
    assert.equal(changed.packaging, 'Box');
    assert.equal(changed.quality, 'high');
});

test('collector corrections to identification details survive a refresh', async (t) => {
    const catalog = await withCatalog(t, () =>
        browse([hopeRelease(marigoldVinyl)]),
    );
    await saveAlbum(catalog.albumId);
    await refreshReleases(catalog.albumId);
    const corrections = {
        packaging: 'Gatefold Cover with obi',
        disambiguation: 'marigold yellow vinyl, signed',
        barcode: '199806983348',
        labels: [
            {
                id: null,
                name: 'Human Re Sources',
                catalogNumber: 'TMMCHLP01X',
            },
        ],
        releaseEvents: [{ country: 'GB', date: '2026-03-27' }],
        status: 'Promotion',
        quality: 'high',
    };
    await catalog.correct(marigoldVinyl, corrections);

    await refreshReleases(catalog.albumId);
    const vinyl = byId(await cachedReleases(catalog), marigoldVinyl);
    const sources = vinyl.metadataSources as Json;
    const values = vinyl.metadataValues as Record<string, Json>;
    for (const field of identificationFields) {
        assert.deepEqual(vinyl[field], corrections[field], field);
        assert.equal(sources[field], 'user', field);
    }
    assert.equal(values.packaging?.musicbrainz, 'Gatefold Cover');
    assert.equal(values.barcode?.musicbrainz, '199806983331');
});

test('a data quality MusicBrainz does not use is unknown', async (t) => {
    const catalog = await withCatalog(t, () =>
        browse([hopeRelease(marigoldVinyl), hopeRelease(hopeCd)]),
    );
    await saveAlbum(catalog.albumId);
    await refreshReleases(catalog.albumId);
    // A correction with an invalid quality does not replace MusicBrainz's.
    await catalog.correct(marigoldVinyl, { quality: 'excellent' });
    await refreshReleases(catalog.albumId);
    assert.equal(
        byId(await cachedReleases(catalog), marigoldVinyl).quality,
        'normal',
    );
    // A stored quality that is not low, normal or high reads as unknown.
    await catalog.execute(
        'update catalog_releases set quality = ? where id = ?',
        ['excellent', hopeCd],
    );
    assert.equal(byId(await cachedReleases(catalog), hopeCd).quality, null);
});

test('a Release without identification details has them unknown', async (t) => {
    const {
        packaging: _packaging,
        barcode: _barcode,
        quality: _quality,
        'release-events': _events,
        ...release
    } = hopeRelease(hopeCd);
    const catalog = await withCatalog(t, () =>
        browse([{ ...release, disambiguation: '', 'label-info': [] }]),
    );
    const response = await PUT(
        new Request(catalog.url, { method: 'PUT' }),
        catalog.context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    const cd = byId(await cachedReleases(catalog), hopeCd);
    for (const field of [
        'packaging',
        'disambiguation',
        'barcode',
        'labels',
        'releaseEvents',
        'quality',
    ]) {
        assert.equal(cd[field], null, field);
        assert.equal((cd.metadataSources as Json)[field], undefined, field);
    }
});

test('an empty barcode is stored as no barcode, apart from a missing one', async (t) => {
    const withBarcode = (id: string, barcode: string | null | undefined) => ({
        ...hopeRelease(id),
        barcode,
    });
    let releases: Json[] = [
        withBarcode(marigoldVinyl, ''),
        withBarcode(hopeCd, null),
    ];
    const catalog = await withCatalog(t, () => browse(releases));
    await saveAlbum(catalog.albumId);
    const refreshedBarcodes = async () => {
        await refreshReleases(catalog.albumId);
        const stored = await cachedReleases(catalog);
        return [marigoldVinyl, hopeCd].map((id) => {
            const { barcode, metadataSources } = byId(stored, id);
            return [barcode, (metadataSources as Json).barcode];
        });
    };
    assert.deepEqual(await refreshedBarcodes(), [
        ['', 'musicbrainz'],
        [null, undefined],
    ]);

    // An unknown barcode becomes "no barcode" at the next refresh, a missing
    // one keeps what is stored, and an entered one replaces it.
    releases = [withBarcode(marigoldVinyl, undefined), withBarcode(hopeCd, '')];
    assert.deepEqual(await refreshedBarcodes(), [
        ['', 'musicbrainz'],
        ['', 'musicbrainz'],
    ]);
    releases = [
        withBarcode(marigoldVinyl, '199806983331'),
        withBarcode(hopeCd, null),
    ];
    assert.deepEqual(await refreshedBarcodes(), [
        ['199806983331', 'musicbrainz'],
        ['', 'musicbrainz'],
    ]);
});

test('Packaging None and a catalog number of [none] are stored as MusicBrainz lists them', async (t) => {
    const cd = hopeRelease(hopeCd);
    cd.packaging = 'None';
    cd['label-info'] = [{ 'catalog-number': '[none]', label: null }];
    const catalog = await withCatalog(t, () => browse([cd]));
    await saveAlbum(catalog.albumId);
    await refreshReleases(catalog.albumId);
    const stored = byId(await cachedReleases(catalog), hopeCd);
    assert.equal(stored.packaging, 'None');
    assert.deepEqual(stored.labels, [
        { id: null, name: null, catalogNumber: '[none]' },
    ]);
});

test('a dropped Release still counts towards the next Release page offset', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    const catalog = await withCatalog(t, () => ({
        'release-count': 3,
        'release-offset': 0,
        releases: [hopeRelease(marigoldVinyl), null],
    }));
    const response = await PUT(
        new Request(catalog.url, { method: 'PUT' }),
        catalog.context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal((await response.json()).nextOffset, 2);
});

test('a Release dropped from a page marks discovery incomplete until a complete one', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    const invalidId = { ...hopeRelease(hopeCd), id: 'not an MBID' };
    let dropped: Json | null = null;
    let catalogOffset = 0;
    const catalog = await withCatalog(t, () => ({
        'release-count': 3,
        'release-offset': catalogOffset,
        releases:
            catalogOffset === 0
                ? [hopeRelease(marigoldVinyl), dropped]
                : [hopeReleases.releases.find((item) => item.id !== hopeCd)],
    }));
    const discover = async () => {
        catalogOffset = 0;
        const first = await PUT(
            new Request(catalog.url, { method: 'PUT' }),
            catalog.context,
        );
        assert.equal(first.status, 200, await first.clone().text());
        const firstPage = await first.json();
        assert.equal(firstPage.nextOffset, 2);
        catalogOffset = 2;
        const last = await PUT(
            new Request(
                `${catalog.url}?offset=2&token=${firstPage.discoveryToken}`,
                { method: 'PUT' },
            ),
            catalog.context,
        );
        assert.equal(last.status, 200, await last.clone().text());
        const cached = await GET(new Request(catalog.url), catalog.context);
        const { fresh, incomplete } = await cached.json();
        return {
            first: firstPage.incomplete,
            last: (await last.json()).incomplete,
            stored: { fresh, incomplete },
        };
    };
    const partial = {
        first: true,
        last: true,
        stored: { fresh: true, incomplete: true },
    };
    assert.deepEqual(await discover(), partial, 'null');
    dropped = invalidId;
    assert.deepEqual(await discover(), partial, 'invalid ID');
    // Both pages are shorter than their limit, which alone says nothing.
    dropped = hopeRelease(hopeCd);
    assert.deepEqual(await discover(), {
        first: false,
        last: false,
        stored: { fresh: true, incomplete: false },
    });
});

test('an incomplete discovery is fresh for a day and a complete one for 30 days', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    let releases: (Json | null)[] = [];
    const catalog = await withCatalog(t, () => ({
        'release-count': releases.length,
        'release-offset': 0,
        releases,
    }));
    const minute = 60_000;
    const day = 24 * 60 * minute;
    const discover = async () => {
        const response = await PUT(
            new Request(catalog.url, { method: 'PUT' }),
            catalog.context,
        );
        assert.equal(response.status, 200, await response.clone().text());
    };
    const storedAfter = async (elapsed: number) => {
        const now = Date.now() + elapsed;
        const clock = t.mock.method(Date, 'now', () => now);
        try {
            const cached = await GET(new Request(catalog.url), catalog.context);
            const { fresh, incomplete } = await cached.json();
            return { fresh, incomplete };
        } finally {
            clock.mock.restore();
        }
    };
    releases = [hopeRelease(marigoldVinyl), null];
    await discover();
    assert.deepEqual(await storedAfter(day - minute), {
        fresh: true,
        incomplete: true,
    });
    assert.deepEqual(await storedAfter(day), {
        fresh: false,
        incomplete: true,
    });
    releases = [hopeRelease(marigoldVinyl)];
    await discover();
    assert.deepEqual(await storedAfter(30 * day - minute), {
        fresh: true,
        incomplete: false,
    });
    assert.equal((await storedAfter(30 * day)).fresh, false);
});

test('a Disc without a format leaves discovery complete, but one whose format was unreadable does not', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    const vinyl = hopeRelease(marigoldVinyl);
    const media = vinyl.media as Json[];
    let release = vinyl;
    const catalog = await withCatalog(t, () => browse([release]));
    const discover = async () => {
        const response = await PUT(
            new Request(catalog.url, { method: 'PUT' }),
            catalog.context,
        );
        assert.equal(response.status, 200, await response.clone().text());
        const stored = byId(await cachedReleases(catalog), marigoldVinyl);
        return {
            incomplete: (await response.json()).incomplete,
            formats: stored.formats,
            mediaKnown: stored.mediaKnown,
        };
    };
    const unknown = { formats: [], mediaKnown: false };
    for (const [name, format, incomplete] of [
        ['null', null, false],
        ['left out', undefined, false],
        ['blank', ' ', false],
        ['unreadable', 42, true],
    ] as const) {
        release = {
            ...vinyl,
            media: media.map((disc) => ({ ...disc, format })),
        };
        assert.deepEqual(await discover(), { ...unknown, incomplete }, name);
    }
    release = { ...vinyl, media: [] };
    assert.deepEqual(
        await discover(),
        { ...unknown, incomplete: false },
        'no Discs listed',
    );
});

test('a label or release event list with a dropped item is unknown and keeps the stored one', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    const complete = hopeRelease(marigoldVinyl);
    let release = complete;
    const catalog = await withCatalog(t, () => browse([release]));
    await saveAlbum(catalog.albumId);
    const stored = async () => {
        const { incomplete, retryable } = await refreshReleases(
            catalog.albumId,
        );
        assert.equal(retryable, false);
        const { labels, releaseEvents } = byId(
            await cachedReleases(catalog),
            marigoldVinyl,
        );
        return { incomplete, labels, releaseEvents };
    };
    const partialLabels = {
        ...complete,
        'label-info': [
            null,
            { 'catalog-number': 'PARTIAL', label: { name: 'Partial' } },
        ],
    };
    const partialEvents = {
        ...complete,
        'release-events': [{ date: '1999', area: null }, null],
    };

    release = { ...partialLabels, 'release-events': [null] };
    assert.deepEqual(await stored(), {
        incomplete: true,
        labels: null,
        releaseEvents: null,
    });
    release = complete;
    const before = await stored();
    assert.equal(before.incomplete, false);
    assert.equal((before.labels as Json[]).length, 1);
    assert.equal((before.releaseEvents as Json[]).length, 1);
    for (const [name, partial] of [
        ['labels', partialLabels],
        ['release events', partialEvents],
    ] as const) {
        release = partial;
        assert.deepEqual(await stored(), { ...before, incomplete: true }, name);
    }
});

test('a label or release event list whose item lost a value keeps the stored one', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    const label = {
        id: 'c4f89a2b-8b94-4557-947a-75dc25b0a655',
        name: 'Human Re Sources',
    };
    const area = {
        id: '8a754a16-0027-3a29-b6d7-2b40ea0481ed',
        name: 'United Kingdom',
        'iso-3166-1-codes': ['GB'],
    };
    const labels = (item: Json) => ({ 'label-info': [item] });
    const events = (item: Json) => ({ 'release-events': [item] });
    const complete = {
        ...hopeRelease(marigoldVinyl),
        ...labels({ 'catalog-number': 'ONE', label }),
        ...events({ date: '2026-04-03', area }),
    };
    let release: Json = complete;
    const catalog = await withCatalog(t, () => browse([release]));
    await saveAlbum(catalog.albumId);
    const refreshed = async (changes: Json) => {
        release = { ...complete, ...changes };
        const { incomplete, retryable } = await refreshReleases(
            catalog.albumId,
        );
        assert.equal(retryable, false);
        const stored = byId(await cachedReleases(catalog), marigoldVinyl);
        return {
            incomplete,
            labels: stored.labels,
            releaseEvents: stored.releaseEvents,
        };
    };
    const before = {
        incomplete: false,
        labels: [{ ...label, catalogNumber: 'ONE' }],
        releaseEvents: [{ country: 'GB', date: '2026-04-03' }],
    };
    assert.deepEqual(await refreshed({}), before);

    const number = { 'catalog-number': 'TWO' };
    const date = { date: '1999' };
    for (const [name, changes] of [
        ['label ID', labels({ ...number, label: { ...label, id: 'no' } })],
        ['label name', labels({ ...number, label: { ...label, name: 1 } })],
        ['label', labels({ ...number, label: 'Human Re Sources' })],
        ['catalog number', labels({ 'catalog-number': 2, label })],
        [
            'inside the label area',
            labels({
                ...number,
                label: { ...label, area: { ...area, id: 1 } },
            }),
        ],
        ['event area', events({ ...date, area: 'GB' })],
        ['event date', events({ date: 1999, area: { ...area, name: 'UK' } })],
        [
            'event country codes',
            events({ ...date, area: { ...area, 'iso-3166-1-codes': 'GB' } }),
        ],
        [
            'an event country code',
            events({ ...date, area: { ...area, 'iso-3166-1-codes': [1] } }),
        ],
    ] as const)
        assert.deepEqual(
            await refreshed(changes),
            { ...before, incomplete: true },
            name,
        );

    for (const [name, missing] of [
        ['null', null],
        ['left out', undefined],
    ] as const) {
        assert.deepEqual(
            await refreshed({
                ...labels({ ...number, label: { id: missing, name: 'New' } }),
                ...events({ date: missing, area }),
            }),
            {
                incomplete: false,
                labels: [{ id: null, name: 'New', catalogNumber: 'TWO' }],
                releaseEvents: [{ country: 'GB', date: null }],
            },
            name,
        );
        assert.deepEqual(
            await refreshed({
                ...labels({ 'catalog-number': missing, label }),
                ...events({ ...date, area: missing }),
            }),
            {
                incomplete: false,
                labels: [{ ...label, catalogNumber: null }],
                releaseEvents: [{ country: null, date: '1999' }],
            },
            name,
        );
    }
    // Without a list there is nothing to replace the stored one with.
    const kept = await refreshed({});
    assert.deepEqual(await refreshed({ 'release-events': null }), kept);
});

test('Album credits that lost a credit or a value inside one keep the stored credits and artist name', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    const raye = {
        id: '8be564c3-dfba-440b-af8c-4ffbceeef45e',
        name: 'RAYE',
    };
    const guest = {
        id: '00000000-0000-4000-8000-000000000090',
        name: 'Guest',
    };
    const first = { name: 'RAYE', joinphrase: ' & ', artist: raye };
    const second = { name: 'Guest', joinphrase: '', artist: guest };
    let credits: unknown[] = [first, second];
    const catalog = await withCatalog(
        t,
        () => browse([]),
        () => ({ ...releaseGroup(hopeId), 'artist-credit': credits }),
    );
    await saveAlbum(catalog.albumId);
    const refreshed = async (sent: unknown[]) => {
        credits = sent;
        const { incomplete, retryable } = await refreshSavedAlbum(
            catalog.albumId,
        );
        assert.equal(retryable, false);
        const [row] = await catalog.execute(
            'select artist, credits from saved_albums where id = ?',
            [catalog.albumId],
        );
        assert.ok(row);
        return {
            incomplete,
            artist: row.artist,
            credits: JSON.parse(String(row.credits)),
        };
    };
    const before = {
        incomplete: false,
        artist: 'RAYE & Guest',
        credits: [
            { ...raye, joinPhrase: ' & ' },
            { ...guest, joinPhrase: '' },
        ],
    };
    assert.deepEqual(await refreshed([first, second]), before);

    const renamed = { ...second, name: 'Renamed' };
    for (const [name, sent] of [
        ['credit', [renamed, null]],
        [
            'Artist ID',
            [first, { ...renamed, artist: { ...guest, id: 'not an MBID' } }],
        ],
        ['Artist', [first, { ...renamed, artist: 'Guest' }]],
        ['credited name', [first, { ...second, name: 1 }]],
        ['join phrase', [{ ...first, joinphrase: 1 }, renamed]],
        [
            'inside the Artist',
            [first, { ...renamed, artist: { ...guest, aliases: [null] } }],
        ],
    ] as const)
        assert.deepEqual(
            await refreshed([...sent]),
            { ...before, incomplete: true },
            name,
        );

    for (const [name, missing] of [
        ['null', null],
        ['left out', undefined],
    ] as const)
        assert.deepEqual(
            await refreshed([
                first,
                {
                    name: missing,
                    joinphrase: missing,
                    artist: { ...guest, name: 'New', type: missing },
                },
            ]),
            {
                incomplete: false,
                artist: 'RAYE & New',
                credits: [
                    { ...raye, joinPhrase: ' & ' },
                    { ...guest, name: 'New', joinPhrase: '' },
                ],
            },
            name,
        );

    // Nothing is lost here, but a known Artist ID is not given up for none.
    const kept = await refreshed([first, second]);
    assert.deepEqual(
        await refreshed([first, { ...renamed, artist: { name: 'Guest' } }]),
        { ...kept, incomplete: true },
    );
});

test('a Release with a dropped disc has unknown discs, track counts, fingerprint and formats', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    const vinyl = hopeRelease(marigoldVinyl);
    vinyl.media = [null, ...(vinyl.media as Json[])];
    const catalog = await withCatalog(t, () => browse([vinyl]));
    const response = await PUT(
        new Request(catalog.url, { method: 'PUT' }),
        catalog.context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    assert.equal((await response.json()).incomplete, true);
    const stored = byId(await cachedReleases(catalog), marigoldVinyl);
    assert.equal(stored.discs, null);
    assert.equal(stored.trackCount, null);
    assert.equal(stored.mediaKnown, false);
    assert.equal(stored.vinylCount, null);
    assert.equal(stored.lpCount, null);
    assert.equal((await catalog.fingerprints()).get(marigoldVinyl), null);
});

test('a disc with a dropped track has an unknown track count and the Release no total or fingerprint', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    const cd = hopeRelease(hopeCd);
    const [medium] = cd.media as Json[];
    assert.ok(medium);
    medium.tracks = [...(medium.tracks as Json[]), null];
    const withDataTrack = hopeRelease(marigoldVinyl);
    const [side] = withDataTrack.media as Json[];
    assert.ok(side);
    side['data-tracks'] = ['not a track'];
    const catalog = await withCatalog(t, () => browse([cd, withDataTrack]));
    const response = await PUT(
        new Request(catalog.url, { method: 'PUT' }),
        catalog.context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    const releases = await cachedReleases(catalog);
    const storedCd = byId(releases, hopeCd);
    assert.deepEqual(storedCd.discs, [
        { position: 1, format: 'CD', title: null, trackCount: null },
    ]);
    assert.equal(storedCd.trackCount, null);
    assert.equal(storedCd.mediaKnown, true);
    const storedVinyl = byId(releases, marigoldVinyl);
    assert.equal((storedVinyl.discs as Json[])[0]?.trackCount, null);
    assert.equal((storedVinyl.discs as Json[])[1]?.trackCount, 9);
    assert.equal(storedVinyl.trackCount, null);
    const fingerprints = await catalog.fingerprints();
    assert.equal(fingerprints.get(hopeCd), null);
    assert.equal(fingerprints.get(marigoldVinyl), null);
});

test('a refresh with a dropped disc or track keeps the stored discs, track counts, fingerprint and vinyl count', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    let releases: Json[] = [hopeRelease(marigoldVinyl)];
    const catalog = await withCatalog(t, () => browse(releases));
    await saveAlbum(catalog.albumId);
    await refreshReleases(catalog.albumId);
    const before = byId(await cachedReleases(catalog), marigoldVinyl);
    assert.equal(before.trackCount, 17);
    assert.equal(before.vinylCount, 2);
    const fingerprintBefore = (await catalog.fingerprints()).get(marigoldVinyl);
    assert.ok(fingerprintBefore);

    const withDroppedDisc = hopeRelease(marigoldVinyl);
    withDroppedDisc.media = [...(withDroppedDisc.media as Json[]), null];
    const withDroppedTrack = hopeRelease(marigoldVinyl);
    const [side] = withDroppedTrack.media as Json[];
    assert.ok(side);
    side.tracks = [null, ...(side.tracks as Json[]).slice(1)];
    for (const [name, release] of [
        ['disc', withDroppedDisc],
        ['track', withDroppedTrack],
    ] as const) {
        releases = [release];
        await refreshReleases(catalog.albumId);
        const after = byId(await cachedReleases(catalog), marigoldVinyl);
        assert.deepEqual(after.discs, before.discs, name);
        assert.equal(after.trackCount, 17, name);
        assert.equal(after.vinylCount, 2, name);
        assert.equal(after.mediaKnown, true, name);
        assert.deepEqual(
            (await catalog.fingerprints()).get(marigoldVinyl),
            fingerprintBefore,
            name,
        );
    }
});

test('a disc whose pregap or data tracks were dropped has an unknown track count and the Release no fingerprint', async (t) => {
    t.mock.method(console, 'warn', () => undefined);
    const invalid = { position: 0, recording: { id: 'not an MBID' } };
    const cd = hopeRelease(hopeCd);
    const [medium] = cd.media as Json[];
    assert.ok(medium);
    medium.pregap = invalid;
    const vinyl = hopeRelease(marigoldVinyl);
    const [side] = vinyl.media as Json[];
    assert.ok(side);
    side['data-tracks'] = [invalid];
    const catalog = await withCatalog(t, () => browse([cd, vinyl]));
    const response = await PUT(
        new Request(catalog.url, { method: 'PUT' }),
        catalog.context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    const releases = await cachedReleases(catalog);
    assert.equal((byId(releases, hopeCd).discs as Json[])[0]?.trackCount, null);
    assert.equal(
        (byId(releases, marigoldVinyl).discs as Json[])[0]?.trackCount,
        null,
    );
    const fingerprints = await catalog.fingerprints();
    assert.equal(fingerprints.get(hopeCd), null);
    assert.equal(fingerprints.get(marigoldVinyl), null);
});
