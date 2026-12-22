import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { register } from 'tsx/esm/api';

register();

const releasesRoute = await import('@/app/api/albums/[id]/releases/route');
const editionsRoute = await import('@/app/api/albums/[id]/editions/route');
const selectionsRoute = await import('@/app/api/albums/[id]/selections/route');
const { createDatabaseConfig } = await import('@/db/config');
const { refreshSavedAlbum } = await import('@/library/refresh');

type Json = Record<string, unknown>;
type Edition = {
    id: string;
    name: string;
    kind: string;
    formats: string[];
    releaseIds: string[];
};

// The five Releases of RAYE's THIS MUSIC MAY CONTAIN HOPE., recorded from
// MusicBrainz: two Digital Media, a CD and two 2×12" vinyls, all with the
// same 17 recordings and released on 2026-03-27.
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
const digital = '06348de9-a1be-4996-88fd-9bbceb6d779a';
const mintVinyl = 'c2414068-184f-4ef5-b88b-591a43d1eae8';
const secondDigital = 'd174af14-93f2-475a-a649-76fbfda4798b';
const marigoldVinyl = 'ef2dba2a-e41f-4ba3-bff8-8287534facf0';
const cd = 'f7d8f88a-752d-4a93-b5d1-520018ba8891';
const added = '00000000-0000-4000-8000-0000000000a1';

function hopeRelease(id: string): Json {
    const release = hopeReleases.releases.find((item) => item.id === id);
    assert.ok(release);
    return structuredClone(release);
}

/** Five Releases in four Formats: the second digital one is a cassette. */
function fiveReleases(): Json[] {
    return hopeReleases.releases.map((release) => {
        const copy = structuredClone(release);
        if (copy.id === secondDigital)
            for (const medium of copy.media as Json[])
                medium.format = 'Cassette';
        return copy;
    });
}

/** A Release like the CD with another ID, date and tracklist. */
function otherRelease(
    id: string,
    { date, recordings }: { date: string | null; recordings: string[] },
): Json {
    const release = hopeRelease(cd);
    release.id = id;
    release.date = date;
    release['release-events'] = [];
    const [medium] = release.media as Json[];
    assert.ok(medium);
    medium.tracks = recordings.map((recording, index) => ({
        id: `00000000-0000-4000-9000-${String(index).padStart(12, '0')}`,
        position: index + 1,
        recording: { id: recording, title: `Track ${index + 1}` },
    }));
    medium['track-count'] = recordings.length;
    return release;
}

function recordingIds(count: number, prefix: string): string[] {
    return Array.from(
        { length: count },
        (_, index) =>
            `00000000-0000-4000-${prefix}-${String(index).padStart(12, '0')}`,
    );
}

async function withCatalog(t: TestContext, initial: Json[]) {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'derived-editions-'),
    );
    const state = { releases: initial, offline: false };
    const catalog = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        if (state.offline) {
            response.writeHead(503).end();
            return;
        }
        response.setHeader('Content-Type', 'application/json');
        response.end(
            JSON.stringify(
                url.pathname.startsWith('/release-group/')
                    ? {
                          id: hopeId,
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
                      }
                    : {
                          'release-count': state.releases.length,
                          'release-offset': 0,
                          releases: state.releases,
                      },
            ),
        );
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
    const context = { params: Promise.resolve({ id: hopeId }) };
    const base = `http://localhost/api/albums/${hopeId}`;
    return {
        state,
        /** Discovers the Album's Releases, as opening its page does. */
        async discover() {
            const response = await releasesRoute.PUT(
                new Request(`${base}/releases?offset=0`, { method: 'PUT' }),
                context,
            );
            return { status: response.status, body: await response.json() };
        },
        /** Runs a whole catalog refresh of the saved Album. */
        async refresh() {
            let result = await refreshSavedAlbum(hopeId);
            while (result.next)
                result = await refreshSavedAlbum(hopeId, result.next);
            return result;
        },
        async editions(): Promise<Edition[]> {
            const response = await editionsRoute.GET(
                new Request(`${base}/editions`),
                context,
            );
            assert.equal(response.status, 200, await response.clone().text());
            return (await response.json()).editions;
        },
        async select(body: Json) {
            const response = await selectionsRoute.PUT(
                new Request(`${base}/selections`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                }),
                context,
            );
            assert.equal(response.status, 200, await response.clone().text());
            return response.json();
        },
        async selections() {
            const response = await selectionsRoute.GET(
                new Request(`${base}/selections`),
                context,
            );
            assert.equal(response.status, 200);
            return response.json();
        },
    };
}

function sorted(values: string[]): string[] {
    return [...values].sort();
}

function editionOf(editions: Edition[], releaseId: string): Edition {
    const edition = editions.find((item) =>
        item.releaseIds.includes(releaseId),
    );
    assert.ok(edition, `Release ${releaseId} has an Edition`);
    return edition;
}

test('five Releases in four Formats with one tracklist are one Standard edition', async (t) => {
    const catalog = await withCatalog(t, fiveReleases());
    assert.equal((await catalog.discover()).status, 200);
    const editions = await catalog.editions();
    assert.equal(editions.length, 1);
    const [standard] = editions;
    assert.ok(standard);
    assert.equal(standard.kind, 'standard');
    assert.equal(standard.name, 'Standard edition');
    assert.deepEqual(
        sorted(standard.releaseIds),
        sorted([digital, mintVinyl, secondDigital, marigoldVinyl, cd]),
    );
    assert.deepEqual(sorted(standard.formats), [
        'cassette',
        'cd',
        'digital',
        'vinyl',
    ]);
});

function withoutTracks(release: Json): Json {
    release.media = (release.media as Json[]).map((medium) => ({
        ...medium,
        'track-count': 0,
        tracks: [],
    }));
    return release;
}

test('a vinyl Release whose tracks MusicBrainz does not list is in the Unknown edition', async (t) => {
    const catalog = await withCatalog(
        t,
        hopeReleases.releases.map((release) =>
            release.id === marigoldVinyl
                ? withoutTracks(structuredClone(release))
                : structuredClone(release),
        ),
    );
    await catalog.discover();
    const editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ kind, name }) => [kind, name]),
        [
            ['standard', 'Standard edition'],
            ['unknown', 'Unknown edition'],
        ],
    );
    assert.deepEqual(editionOf(editions, marigoldVinyl).releaseIds, [
        marigoldVinyl,
    ]);
    assert.equal(editionOf(editions, cd).kind, 'standard');
});

test('an Album whose Releases have no tracklists has only an Unknown edition', async (t) => {
    const catalog = await withCatalog(
        t,
        hopeReleases.releases.map((release) =>
            withoutTracks(structuredClone(release)),
        ),
    );
    await catalog.discover();
    const editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ kind, releaseIds }) => [kind, releaseIds.length]),
        [['unknown', 5]],
    );
});

test('the Standard edition has the tracklist of the earliest Official Release', async (t) => {
    const early = '00000000-0000-4000-8000-0000000000e1';
    const catalog = await withCatalog(t, [
        ...hopeReleases.releases.map((release) => structuredClone(release)),
        otherRelease(early, {
            date: '2025-01-01',
            recordings: recordingIds(3, 'a000'),
        }),
    ]);
    await catalog.discover();
    const editions = await catalog.editions();
    assert.deepEqual(editionOf(editions, early).releaseIds, [early]);
    assert.equal(editionOf(editions, early).kind, 'standard');
    assert.equal(editionOf(editions, cd).kind, 'unknown');
});

test('a tie for the Standard edition goes to the tracklist with the most Releases', async (t) => {
    const other = '00000000-0000-4000-8000-0000000000f1';
    const catalog = await withCatalog(t, [
        ...hopeReleases.releases.map((release) => structuredClone(release)),
        otherRelease(other, {
            date: '2026-03-27',
            recordings: recordingIds(3, 'b000'),
        }),
    ]);
    await catalog.discover();
    const editions = await catalog.editions();
    assert.equal(editionOf(editions, cd).kind, 'standard');
    assert.equal(editionOf(editions, other).kind, 'unknown');
});

test('without a dated Official Release, the tracklist with the most Releases is the Standard edition', async (t) => {
    const other = '00000000-0000-4000-8000-0000000000f1';
    const catalog = await withCatalog(t, [
        ...hopeReleases.releases.map((release) => ({
            ...structuredClone(release),
            date: null,
            'release-events': [],
        })),
        otherRelease(other, {
            date: null,
            recordings: recordingIds(3, 'b000'),
        }),
    ]);
    await catalog.discover();
    const editions = await catalog.editions();
    assert.equal(editionOf(editions, cd).kind, 'standard');
    assert.equal(editionOf(editions, other).kind, 'unknown');
});

test('a Copy keeps its Edition when MusicBrainz adds a Release to the group', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        hopeRelease(digital),
    ]);
    await catalog.discover();
    const [standard] = await catalog.editions();
    assert.ok(standard);
    await catalog.select({
        list: 'library',
        selections: [{ editionId: standard.id, formats: ['cd'] }],
    });
    await catalog.select({
        list: 'wishlist',
        selections: [{ editionId: standard.id, formats: ['vinyl'] }],
    });

    const addedRelease = hopeRelease(marigoldVinyl);
    addedRelease.id = added;
    catalog.state.releases = [
        hopeRelease(cd),
        hopeRelease(digital),
        addedRelease,
    ];
    await catalog.refresh();
    const editions = await catalog.editions();
    assert.equal(editions.length, 1);
    assert.equal(editions[0]?.id, standard.id);
    assert.deepEqual(
        sorted(editions[0]?.releaseIds ?? []),
        sorted([cd, digital, added]),
    );
    const selections = await catalog.selections();
    assert.deepEqual(
        selections.editions.map((edition: Json) => [
            edition.id,
            edition.libraryFormats,
            edition.wishlistFormats,
        ]),
        [[standard.id, ['cd'], ['vinyl']]],
    );
});

test('a Copy naming a Release follows the Release to its new Edition', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        hopeRelease(digital),
        hopeRelease(secondDigital),
    ]);
    await catalog.discover();
    const [standard] = await catalog.editions();
    assert.ok(standard);
    await catalog.select({
        list: 'library',
        selections: [
            { editionId: standard.id, formats: null, releaseIds: [cd] },
        ],
    });

    // MusicBrainz adds a bonus track to the CD, so its tracklist differs.
    const changed = hopeRelease(cd);
    const [medium] = changed.media as Json[];
    assert.ok(medium);
    (medium.tracks as Json[]).push({
        id: '00000000-0000-4000-9000-0000000000ff',
        position: 18,
        recording: {
            id: '00000000-0000-4000-a000-0000000000ff',
            title: 'Bonus track',
        },
    });
    catalog.state.releases = [
        changed,
        hopeRelease(digital),
        hopeRelease(secondDigital),
    ];
    await catalog.refresh();
    const editions = await catalog.editions();
    assert.equal(editionOf(editions, digital).id, standard.id);
    assert.equal(editionOf(editions, cd).kind, 'unknown');
    const selections = await catalog.selections();
    assert.deepEqual(selections.libraryReleaseIds, [cd]);
    assert.deepEqual(
        selections.editions.map((edition: Json) => [
            edition.kind,
            edition.libraryCount,
        ]),
        [
            ['standard', 0],
            ['unknown', 1],
        ],
    );
});

test('an emptied Edition is kept while a wish references it and removed otherwise', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        hopeRelease(digital),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const unknown = editionOf(await catalog.editions(), marigoldVinyl);
    assert.equal(unknown.kind, 'unknown');
    await catalog.select({
        list: 'wishlist',
        selections: [{ editionId: unknown.id, formats: [] }],
    });

    // The vinyl's tracks are listed now, so the Unknown edition is empty.
    catalog.state.releases = [
        hopeRelease(cd),
        hopeRelease(digital),
        hopeRelease(marigoldVinyl),
    ];
    await catalog.discover();
    let editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ id, releaseIds }) => [id, releaseIds.length]),
        [
            [editionOf(editions, cd).id, 3],
            [unknown.id, 0],
        ],
    );

    await catalog.select({ list: 'wishlist', selections: [] });
    await catalog.discover();
    editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ kind }) => kind),
        ['standard'],
    );
});

test('offline, the stored Editions are served unchanged', async (t) => {
    const catalog = await withCatalog(t, fiveReleases());
    await catalog.discover();
    const before = await catalog.editions();
    catalog.state.offline = true;
    catalog.state.releases = [hopeRelease(cd)];
    const discovery = await catalog.discover();
    assert.notEqual(discovery.status, 200);
    assert.deepEqual(await catalog.editions(), before);
});

test('an Album without Editions can be saved to its Unknown edition', async (t) => {
    const catalog = await withCatalog(t, []);
    await catalog.discover();
    assert.deepEqual(await catalog.editions(), []);
    const saved = await catalog.select({
        list: 'library',
        selections: [{ editionId: null, formats: ['vinyl'] }],
    });
    assert.deepEqual(
        saved.editions.map((edition: Json) => [
            edition.kind,
            edition.name,
            edition.libraryFormats,
        ]),
        [['unknown', 'Unknown edition', ['vinyl']]],
    );

    // Once discovered, the Releases form a Standard edition, which takes
    // over the Edition the Copy was saved to while it had no Releases.
    const [unknown] = saved.editions;
    catalog.state.releases = [hopeRelease(cd)];
    await catalog.discover();
    const editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ id, kind, releaseIds }) => [id, kind, releaseIds]),
        [[unknown.id, 'standard', [cd]]],
    );
    const selections = await catalog.selections();
    assert.deepEqual(
        selections.editions.map((edition: Json) => [
            edition.kind,
            edition.libraryFormats,
        ]),
        [['standard', ['vinyl']]],
    );
});

test('a year-only Official date ties with a full date in that year', async (t) => {
    const other = '00000000-0000-4000-8000-0000000000f1';
    const catalog = await withCatalog(t, [
        ...hopeReleases.releases.map((release) => structuredClone(release)),
        otherRelease(other, {
            date: '2026',
            recordings: recordingIds(3, 'b000'),
        }),
    ]);
    await catalog.discover();
    const editions = await catalog.editions();
    assert.equal(editionOf(editions, cd).kind, 'standard');
    assert.equal(editionOf(editions, other).kind, 'unknown');
});

test('a new Standard tracklist takes the stored Standard edition rather than a duplicate', async (t) => {
    const other = '00000000-0000-4000-8000-0000000000f1';
    const later = otherRelease(other, {
        date: '2026-04-01',
        recordings: recordingIds(3, 'b000'),
    });
    const withoutTracklists = [mintVinyl, marigoldVinyl, secondDigital].map(
        (id) => withoutTracks(hopeRelease(id)),
    );
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        hopeRelease(digital),
        later,
        ...withoutTracklists,
    ]);
    await catalog.discover();
    const standard = editionOf(await catalog.editions(), cd);
    assert.equal(standard.kind, 'standard');
    await catalog.select({
        list: 'library',
        selections: [{ editionId: standard.id, formats: ['cd'] }],
    });

    // MusicBrainz dates the other tracklist earlier, so it is the Standard
    // tracklist now. Its old Edition, the Unknown one, keeps the Releases
    // without tracklists, so the Standard group shares no Edition.
    catalog.state.releases = [
        hopeRelease(cd),
        hopeRelease(digital),
        { ...later, date: '2025-01-01' },
        ...withoutTracklists,
    ];
    await catalog.discover();
    const editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ id, kind, releaseIds }) => [id, kind, releaseIds]),
        [
            [standard.id, 'standard', [other]],
            [
                editionOf(editions, cd).id,
                'unknown',
                editionOf(editions, cd).releaseIds,
            ],
        ],
    );
    const selections = await catalog.selections();
    assert.deepEqual(
        selections.editions.map((edition: Json) => [
            edition.kind,
            edition.libraryFormats,
        ]),
        [
            ['standard', ['cd']],
            ['unknown', null],
        ],
    );
});

test('saving to the Unknown edition after Editions were derived asks for a reload', async (t) => {
    const catalog = await withCatalog(t, [hopeRelease(cd)]);
    await catalog.discover();
    const response = await selectionsRoute.PUT(
        new Request(`http://localhost/api/albums/${hopeId}/selections`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                list: 'library',
                selections: [{ editionId: null, formats: ['cd'] }],
            }),
        }),
        { params: Promise.resolve({ id: hopeId }) },
    );
    assert.equal(response.status, 409);
    assert.deepEqual(
        (await catalog.editions()).map(({ kind }) => kind),
        ['standard'],
    );
});
