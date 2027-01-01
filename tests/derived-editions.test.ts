import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { register } from 'tsx/esm/api';
import type { WriteEntityManager } from '@/db/write-queue';

register();

const releasesRoute = await import('@/app/api/albums/[id]/releases/route');
const editionsRoute = await import('@/app/api/albums/[id]/editions/route');
const selectionsRoute = await import('@/app/api/albums/[id]/selections/route');
const releaseEditionRoute =
    await import('@/app/api/albums/[id]/releases/[releaseId]/edition/route');
const editionRoute =
    await import('@/app/api/albums/[id]/editions/[editionId]/route');
const editionNameRoute =
    await import('@/app/api/albums/[id]/editions/[editionId]/name/route');
const { createDatabaseConfig } = await import('@/db/config');
const { AlbumEntity, CopyEntity, WishlistSelectionEntity } =
    await import('@/db/entities');
const { deriveEditions } = await import('@/library/edition-derivation');
const { refreshSavedAlbum } = await import('@/library/refresh');
const { listSelectedAlbums } = await import('@/library/selections');
const { copyIds, madeFrom } = await import('./support/made-from.ts');
const { changeWish, unwishEdition, wishForEdition } =
    await import('./support/wishes.ts');

type Json = Record<string, unknown>;
type Edition = {
    id: string;
    name: string;
    kind: string;
    formats: string[];
    releaseIds: string[];
    derivedName: string;
    movedReleaseIds: string[];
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
            `00000000-${prefix}-4000-8000-${String(index).padStart(12, '0')}`,
    );
}

async function withCatalog(
    t: TestContext,
    initial: Json[],
    albumTitle = 'THIS MUSIC MAY CONTAIN HOPE.',
) {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'derived-editions-'),
    );
    const state = { releases: initial, offline: false };
    const catalog = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        // The same server stands in for the Cover Art Archive, without covers.
        if (url.pathname.endsWith('/front-250')) {
            response.writeHead(404).end();
            return;
        }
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
                          title: albumTitle,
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
    const previousArtwork = process.env.DISCFOLIO_ARTWORK_URL;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
    process.env.DISCFOLIO_ARTWORK_URL = `http://127.0.0.1:${address.port}/`;
    t.after(async () => {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        if (previousCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
        if (previousArtwork === undefined)
            delete process.env.DISCFOLIO_ARTWORK_URL;
        else process.env.DISCFOLIO_ARTWORK_URL = previousArtwork;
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
        /** Saves a dialog's draft, made from the Editions shown now unless `body` names others. */
        async save(body: Json): Promise<Response> {
            return selectionsRoute.PUT(
                new Request(`${base}/selections`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        madeFrom: await madeFrom(hopeId),
                        ...body,
                    }),
                }),
                context,
            );
        },
        async select(body: Json) {
            const response = await this.save(body);
            assert.equal(response.status, 200, await response.clone().text());
            return response.json();
        },
        /** Wishes for an Edition, as its heart does. */
        async wish(editionId: string, formats: string[]) {
            const response = await wishForEdition(hopeId, editionId, formats);
            assert.equal(response.status, 200, await response.clone().text());
        },
        async unwish(editionId: string) {
            const response = await unwishEdition(hopeId, editionId);
            assert.equal(response.status, 200, await response.clone().text());
        },
        async selections() {
            const response = await selectionsRoute.GET(
                new Request(`${base}/selections`),
                context,
            );
            assert.equal(response.status, 200);
            return response.json();
        },
        /** Moves a Release to an Edition, or undoes its move with null. */
        async move(releaseId: string, editionId: string | null) {
            const releaseContext = {
                params: Promise.resolve({ id: hopeId, releaseId }),
            };
            const url = `${base}/releases/${releaseId}/edition`;
            const response =
                editionId === null
                    ? await releaseEditionRoute.DELETE(
                          new Request(url, { method: 'DELETE' }),
                          releaseContext,
                      )
                    : await releaseEditionRoute.PUT(
                          new Request(url, {
                              method: 'PUT',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ editionId }),
                          }),
                          releaseContext,
                      );
            return { status: response.status, body: await response.json() };
        },
        /** Renames an Edition, or undoes its rename with null. */
        async rename(editionId: string, name: string | null) {
            const editionContext = {
                params: Promise.resolve({ id: hopeId, editionId }),
            };
            const url = `${base}/editions/${editionId}/name`;
            const response =
                name === null
                    ? await editionNameRoute.DELETE(
                          new Request(url, { method: 'DELETE' }),
                          editionContext,
                      )
                    : await editionNameRoute.PUT(
                          new Request(url, {
                              method: 'PUT',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ name }),
                          }),
                          editionContext,
                      );
            return { status: response.status, body: await response.json() };
        },
        /** Makes a collector-made Edition and moves the Release into it. */
        async make(releaseId: string, name: string) {
            const response = await editionsRoute.POST(
                new Request(`${base}/editions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ releaseId, name }),
                }),
                context,
            );
            return { status: response.status, body: await response.json() };
        },
        /** Deletes an Edition the collector made. */
        async remove(editionId: string) {
            const response = await editionRoute.DELETE(
                new Request(`${base}/editions/${editionId}`, {
                    method: 'DELETE',
                }),
                { params: Promise.resolve({ id: hopeId, editionId }) },
            );
            return { status: response.status, body: await response.json() };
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
    await catalog.wish(standard.id, ['vinyl']);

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
    assert.equal(editionOf(editions, cd).name, 'Expanded edition (+1 track)');
    const selections = await catalog.selections();
    assert.deepEqual(selections.libraryReleaseIds, [cd]);
    assert.deepEqual(
        selections.editions.map((edition: Json) => [
            edition.kind,
            edition.libraryCount,
        ]),
        [
            ['standard', 0],
            ['expanded', 1],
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
    await catalog.wish(unknown.id, []);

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

    await catalog.unwish(unknown.id);
    await catalog.discover();
    editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ kind }) => kind),
        ['standard'],
    );
});

for (const list of ['library', 'wishlist'] as const)
    test(`an emptied Edition is kept when a ${list} entry is saved to it after derivation loaded the entries`, async (t) => {
        const catalog = await withCatalog(t, [
            hopeRelease(cd),
            withoutTracks(hopeRelease(marigoldVinyl)),
        ]);
        await catalog.discover();
        const discovered = await catalog.editions();
        const unknown = editionOf(discovered, marigoldVinyl);
        await catalog.wish(unknown.id, []);
        // The wish keeps the Unknown edition when it empties, then moves to
        // the Standard edition, so nothing references the Unknown one.
        catalog.state.releases = [hopeRelease(cd), hopeRelease(marigoldVinyl)];
        await catalog.discover();
        await catalog.wish(editionOf(discovered, cd).id, []);
        await catalog.unwish(unknown.id);

        const other = await MikroORM.init(createDatabaseConfig());
        const entry = {
            id: '00000000-0000-4000-b000-000000000001',
            album: hopeId,
            edition: unknown.id,
        };
        let saved = false;
        const orm = await MikroORM.init({
            ...createDatabaseConfig(),
            subscribers: [
                {
                    // Wishes are the last thing derivation loads.
                    getSubscribedEntities: () => [WishlistSelectionEntity],
                    async onLoad() {
                        if (saved) return;
                        saved = true;
                        const em = other.em.fork();
                        if (list === 'library')
                            em.create(CopyEntity, { ...entry, format: 'cd' });
                        else
                            em.create(WishlistSelectionEntity, {
                                ...entry,
                                formats: [],
                            });
                        await em.flush();
                    },
                },
            ],
        });
        try {
            // Outside the queue and without a transaction, as only another
            // process can write while a queued derivation runs.
            const em = orm.em.fork() as WriteEntityManager;
            await deriveEditions(
                em,
                await em.findOneOrFail(AlbumEntity, { id: hopeId }),
            );
        } finally {
            await orm.close();
            await other.close();
        }

        assert.ok(saved);
        const { editions } = await catalog.selections();
        assert.deepEqual(
            editions.map((edition: Json) => [edition.id, edition.libraryCount]),
            [
                [editionOf(discovered, cd).id, 0],
                [unknown.id, list === 'library' ? 1 : 0],
            ],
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
    const response = await catalog.save({
        list: 'library',
        selections: [{ editionId: null, formats: ['cd'] }],
    });
    assert.equal(response.status, 409);
    assert.deepEqual(
        (await catalog.editions()).map(({ kind }) => kind),
        ['standard'],
    );
});

/** The CD's 17 recordings, the Standard tracklist of the Hope Releases. */
function standardRecordings(): string[] {
    const [medium] = hopeRelease(cd).media as Json[];
    assert.ok(medium);
    return (medium.tracks as Json[]).map(
        (track) => (track.recording as Json).id as string,
    );
}

test('a deluxe CD with extra tracks and "Deluxe" in its disambiguation is a Deluxe edition', async (t) => {
    const deluxe = '00000000-0000-4000-8000-0000000000d1';
    const catalog = await withCatalog(t, [
        ...hopeReleases.releases.map((release) => structuredClone(release)),
        {
            ...otherRelease(deluxe, {
                date: '2026-03-27',
                recordings: [
                    ...standardRecordings(),
                    ...recordingIds(3, 'd000'),
                ],
            }),
            disambiguation: 'DELUXE',
        },
    ]);
    await catalog.discover();
    const editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ kind, name, releaseIds, formats }) => [
            kind,
            name,
            releaseIds.length,
            formats,
        ]),
        [
            ['standard', 'Standard edition', 5, ['vinyl', 'cd', 'digital']],
            ['named', 'Deluxe edition', 1, ['cd']],
        ],
    );
    assert.deepEqual(editionOf(editions, deluxe).releaseIds, [deluxe]);
    assert.deepEqual(
        (await catalog.selections()).editions.map(({ name, formats }: Json) => [
            name,
            formats,
        ]),
        [
            ['Standard edition', ['vinyl', 'cd', 'digital']],
            ['Deluxe edition', ['cd']],
        ],
    );
});

test('a Japanese CD with one bonus track and no keyword is "Expanded edition (+1 track)"', async (t) => {
    const japanese = '00000000-0000-4000-8000-0000000000a2';
    const catalog = await withCatalog(t, [
        ...hopeReleases.releases.map((release) => structuredClone(release)),
        {
            ...otherRelease(japanese, {
                date: '2026-04-15',
                recordings: [
                    ...standardRecordings(),
                    ...recordingIds(1, 'e000'),
                ],
            }),
            country: 'JP',
            disambiguation: 'Japanese edition with bonus track',
        },
    ]);
    await catalog.discover();
    const edition = editionOf(await catalog.editions(), japanese);
    assert.equal(edition.kind, 'expanded');
    assert.equal(edition.name, 'Expanded edition (+1 track)');
    assert.deepEqual(edition.formats, ['cd']);
});

test('Super Deluxe wins over Deluxe', async (t) => {
    const superDeluxe = '00000000-0000-4000-8000-0000000000d2';
    const catalog = await withCatalog(t, [
        ...hopeReleases.releases.map((release) => structuredClone(release)),
        {
            ...otherRelease(superDeluxe, {
                date: '2026-11-01',
                recordings: [
                    ...standardRecordings(),
                    ...recordingIds(9, 'd000'),
                ],
            }),
            title: 'THIS MUSIC MAY CONTAIN HOPE. (Deluxe)',
            disambiguation: 'super deluxe box set',
        },
    ]);
    await catalog.discover();
    assert.equal(
        editionOf(await catalog.editions(), superDeluxe).name,
        'Super Deluxe edition',
    );
});

test('a Remastered group with new recordings is separate from the original', async (t) => {
    const remaster = '00000000-0000-4000-8000-0000000000c1';
    const catalog = await withCatalog(t, [
        ...hopeReleases.releases.map((release) => structuredClone(release)),
        (() => {
            const release = otherRelease(remaster, {
                date: '2036-03-27',
                recordings: recordingIds(17, 'c000'),
            });
            const [medium] = release.media as Json[];
            assert.ok(medium);
            medium.title = '2036 Remastered';
            return release;
        })(),
    ]);
    await catalog.discover();
    const editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ kind, name, releaseIds }) => [
            kind,
            name,
            releaseIds.length,
        ]),
        [
            ['standard', 'Standard edition', 5],
            ['named', 'Remastered edition', 1],
        ],
    );
    assert.deepEqual(editionOf(editions, remaster).releaseIds, [remaster]);
});

test('Editions are ordered Standard, named, Expanded by track count, then Unknown, and same names get track counts', async (t) => {
    const release = (
        id: string,
        extra: number,
        prefix: string,
        disambiguation: string | null,
    ) => ({
        ...otherRelease(id, {
            date: '2026-06-01',
            recordings: [
                ...standardRecordings(),
                ...recordingIds(extra, prefix),
            ],
        }),
        disambiguation,
    });
    const ids = Array.from(
        { length: 6 },
        (_, index) => `00000000-0000-4000-8000-0000000001${index}0`,
    );
    const catalog = await withCatalog(t, [
        ...hopeReleases.releases.map((item) => structuredClone(item)),
        release(ids[0]!, 3, 'e100', null),
        release(ids[1]!, 1, 'e200', null),
        release(ids[2]!, 3, 'e300', 'Deluxe'),
        release(ids[3]!, 1, 'e400', 'Anniversary'),
        release(ids[4]!, 8, 'e500', 'Deluxe'),
        otherRelease(ids[5]!, {
            date: '2026-06-01',
            recordings: recordingIds(4, 'e600'),
        }),
    ]);
    await catalog.discover();
    const expected = [
        'Standard edition',
        'Anniversary edition',
        'Deluxe edition (20 tracks)',
        'Deluxe edition (25 tracks)',
        'Expanded edition (+1 track)',
        'Expanded edition (+3 tracks)',
        'Unknown edition',
    ];
    assert.deepEqual(
        (await catalog.editions()).map(({ name }) => name),
        expected,
    );
    assert.deepEqual(
        (await catalog.selections()).editions.map(
            ({ name }: { name: string }) => name,
        ),
        expected,
    );
});

test('a new named group takes the stored Edition of its name, not another emptied one', async (t) => {
    const named = (id: string, prefix: string, disambiguation: string) => ({
        ...otherRelease(id, {
            date: '2026-06-01',
            recordings: [...standardRecordings(), ...recordingIds(2, prefix)],
        }),
        disambiguation,
    });
    const first = '00000000-0000-4000-8000-0000000002a0';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        named(first, 'f100', 'Deluxe'),
    ]);
    await catalog.discover();
    const deluxe = editionOf(await catalog.editions(), first);
    assert.equal(deluxe.name, 'Deluxe edition');
    await catalog.select({
        list: 'library',
        selections: [{ editionId: deluxe.id, formats: ['cd'] }],
    });

    // The first Deluxe Release turns out to have the Standard tracklist, so
    // its Edition is left empty and kept for the Copy. Then an Anniversary
    // and another Deluxe Release appear, sharing no Edition.
    const anniversary = '00000000-0000-4000-8000-0000000002b0';
    const second = '00000000-0000-4000-8000-0000000002c0';
    catalog.state.releases = [
        hopeRelease(cd),
        { ...hopeRelease(cd), id: first, disambiguation: 'Deluxe' },
        named(anniversary, 'f200', 'Anniversary'),
        named(second, 'f100', 'Deluxe'),
    ];
    await catalog.refresh();
    const editions = await catalog.editions();
    assert.equal(editionOf(editions, second).id, deluxe.id);
    assert.notEqual(editionOf(editions, anniversary).id, deluxe.id);
    assert.deepEqual(
        editions.map(({ name }) => name),
        ['Standard edition', 'Anniversary edition', 'Deluxe edition'],
    );
});

test('a tie for the Standard edition between equal groups goes to the one without a keyword', async (t) => {
    // Like Full Circle: a CD and a "Full Circle (Deluxe)" digital Release
    // with one more track, both released on the same day.
    const deluxe = '00000000-0000-4000-8000-0000000000d3';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        {
            ...otherRelease(deluxe, {
                date: hopeRelease(cd).date as string,
                recordings: [
                    ...standardRecordings(),
                    ...recordingIds(1, 'd300'),
                ],
            }),
            title: 'THIS MUSIC MAY CONTAIN HOPE. (Deluxe)',
        },
    ]);
    await catalog.discover();
    assert.deepEqual(
        (await catalog.editions()).map(({ name, releaseIds }) => [
            name,
            releaseIds,
        ]),
        [
            ['Standard edition', [cd]],
            ['Deluxe edition', [deluxe]],
        ],
    );
});

test('a new named group does not take an emptied Edition of another name that a Copy keeps', async (t) => {
    const named = (id: string, prefix: string, disambiguation: string) => ({
        ...otherRelease(id, {
            date: '2026-06-01',
            recordings: [...standardRecordings(), ...recordingIds(2, prefix)],
        }),
        disambiguation,
    });
    const first = '00000000-0000-4000-8000-0000000003a0';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        named(first, 'f400', 'Anniversary'),
    ]);
    await catalog.discover();
    const anniversary = editionOf(await catalog.editions(), first);
    await catalog.select({
        list: 'library',
        selections: [{ editionId: anniversary.id, formats: ['cd'] }],
    });

    // The Anniversary Release turns out to have the Standard tracklist, so
    // its Edition is left empty and kept for the Copy. Later a Deluxe
    // Release appears that shares no Edition.
    const deluxe = '00000000-0000-4000-8000-0000000003b0';
    catalog.state.releases = [
        hopeRelease(cd),
        { ...hopeRelease(cd), id: first, disambiguation: 'Anniversary' },
    ];
    await catalog.refresh();
    catalog.state.releases = [
        ...catalog.state.releases,
        named(deluxe, 'f500', 'Deluxe'),
    ];
    await catalog.refresh();
    const editions = await catalog.editions();
    assert.notEqual(editionOf(editions, deluxe).id, anniversary.id);
    assert.deepEqual(
        editions.map(({ id, name, releaseIds }) => [
            id === anniversary.id,
            name,
            releaseIds.length,
        ]),
        [
            [false, 'Standard edition', 2],
            [true, 'Anniversary edition', 0],
            [false, 'Deluxe edition', 1],
        ],
    );
});

test('a new named group does not take an emptied Unknown edition that a Copy keeps', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const unknown = editionOf(await catalog.editions(), marigoldVinyl);
    assert.equal(unknown.kind, 'unknown');
    await catalog.select({
        list: 'library',
        selections: [{ editionId: unknown.id, formats: ['vinyl'] }],
    });

    // The vinyl's tracks are listed now, so the Unknown edition is empty
    // and kept for the Copy. Later a Deluxe Release appears that shares no
    // Edition.
    catalog.state.releases = [hopeRelease(cd), hopeRelease(marigoldVinyl)];
    await catalog.refresh();
    const deluxe = '00000000-0000-4000-8000-0000000003c0';
    catalog.state.releases = [
        ...catalog.state.releases,
        {
            ...otherRelease(deluxe, {
                date: '2026-06-01',
                recordings: [
                    ...standardRecordings(),
                    ...recordingIds(2, 'f600'),
                ],
            }),
            disambiguation: 'Deluxe',
        },
    ];
    await catalog.refresh();
    const editions = await catalog.editions();
    assert.notEqual(editionOf(editions, deluxe).id, unknown.id);
    assert.deepEqual(
        editions.map(({ id, kind, name, releaseIds }) => [
            id === unknown.id,
            kind,
            name,
            releaseIds.length,
        ]),
        [
            [false, 'standard', 'Standard edition', 2],
            [false, 'named', 'Deluxe edition', 1],
            [true, 'unknown', 'Unknown edition', 0],
        ],
    );
    const selections = await catalog.selections();
    assert.deepEqual(
        selections.editions.map((edition: Json) => [
            edition.kind,
            edition.libraryFormats,
        ]),
        [
            ['standard', null],
            ['named', null],
            ['unknown', ['vinyl']],
        ],
    );
});

test('a keyword Expanded edition sorts among the named Editions, apart from Expanded editions named by track count', async (t) => {
    const release = (id: string, prefix: string, disambiguation: string) => ({
        ...otherRelease(id, {
            date: '2026-06-01',
            recordings: [...standardRecordings(), ...recordingIds(2, prefix)],
        }),
        disambiguation,
    });
    const ids = Array.from(
        { length: 4 },
        (_, index) => `00000000-0000-4000-8000-0000000004${index}0`,
    );
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        release(ids[0]!, 'f700', 'Remastered'),
        release(ids[1]!, 'f800', 'Expanded'),
        release(ids[2]!, 'f900', 'Anniversary'),
        {
            ...otherRelease(ids[3]!, {
                date: '2026-06-01',
                recordings: [
                    ...standardRecordings(),
                    ...recordingIds(1, 'fa00'),
                ],
            }),
        },
    ]);
    await catalog.discover();
    assert.deepEqual(
        (await catalog.editions()).map(({ kind, name }) => [kind, name]),
        [
            ['standard', 'Standard edition'],
            ['named', 'Anniversary edition'],
            ['named', 'Expanded edition'],
            ['named', 'Remastered edition'],
            ['expanded', 'Expanded edition (+1 track)'],
        ],
    );
});

/** An Expanded Release: the Standard recordings and one bonus track. */
function bonusRelease(
    id: string,
    bonus: string,
    { country, date }: { country: string; date: string },
): Json {
    return {
        ...otherRelease(id, {
            date,
            recordings: [...standardRecordings(), ...recordingIds(1, bonus)],
        }),
        country,
    };
}

test('Expanded editions with the same name are told apart by the country of their earliest Release', async (t) => {
    const japanese = '00000000-0000-4000-8000-0000000004a0';
    const british = '00000000-0000-4000-8000-0000000004b0';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        bonusRelease(british, 'f600', { country: 'GB', date: '2026-04-01' }),
        bonusRelease(japanese, 'f700', { country: 'JP', date: '2026-04-01' }),
    ]);
    await catalog.discover();
    assert.deepEqual(
        (await catalog.editions()).map(({ name, releaseIds }) => [
            name,
            releaseIds,
        ]),
        [
            ['Standard edition', [cd]],
            ['Expanded edition (+1 track, Japan)', [japanese]],
            ['Expanded edition (+1 track, United Kingdom)', [british]],
        ],
    );
});

test('Editions with the same name and country are told apart by the date of their earliest Release', async (t) => {
    const first = '00000000-0000-4000-8000-0000000004c0';
    const second = '00000000-0000-4000-8000-0000000004d0';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        bonusRelease(second, 'f800', { country: 'JP', date: '2026-05-01' }),
        bonusRelease(first, 'f900', { country: 'JP', date: '2026-04-01' }),
    ]);
    await catalog.discover();
    assert.deepEqual(
        (await catalog.editions()).map(({ name, releaseIds }) => [
            name,
            releaseIds,
        ]),
        [
            ['Standard edition', [cd]],
            ['Expanded edition (+1 track, 2026-04-01)', [first]],
            ['Expanded edition (+1 track, 2026-05-01)', [second]],
        ],
    );
});

test('Editions alike in name, country and date are numbered', async (t) => {
    const first = '00000000-0000-4000-8000-0000000004e0';
    const second = '00000000-0000-4000-8000-0000000004f0';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        bonusRelease(second, 'fa00', { country: 'JP', date: '2026-04-01' }),
        bonusRelease(first, 'fb00', { country: 'JP', date: '2026-04-01' }),
    ]);
    await catalog.discover();
    assert.deepEqual(
        (await catalog.editions()).map(({ name, releaseIds }) => [
            name,
            releaseIds,
        ]),
        [
            ['Standard edition', [cd]],
            ['Expanded edition (+1 track)', [first]],
            ['Expanded edition 2 (+1 track)', [second]],
        ],
    );
});

test('a unique name gets no country or date', async (t) => {
    const deluxe = '00000000-0000-4000-8000-000000000500';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        bonusRelease('00000000-0000-4000-8000-000000000510', 'fc00', {
            country: 'JP',
            date: '2026-04-01',
        }),
        {
            ...bonusRelease(deluxe, 'fd00', {
                country: 'GB',
                date: '2026-04-01',
            }),
            disambiguation: 'Deluxe',
        },
    ]);
    await catalog.discover();
    assert.deepEqual(
        (await catalog.editions()).map(({ name }) => name),
        ['Standard edition', 'Deluxe edition', 'Expanded edition (+1 track)'],
    );
});

test('Deluxe editions with the same track count are told apart by the date of their earliest Release', async (t) => {
    const deluxe = (id: string, bonus: string, date: string) => ({
        ...bonusRelease(id, bonus, { country: 'GB', date }),
        disambiguation: 'Deluxe',
    });
    const first = '00000000-0000-4000-8000-000000000520';
    const later = '00000000-0000-4000-8000-000000000530';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        deluxe(later, 'fe00', '2027-05-03'),
        deluxe(first, 'ff00', '2026-05-03'),
    ]);
    await catalog.discover();
    assert.deepEqual(
        (await catalog.editions()).map(({ name, releaseIds }) => [
            name,
            releaseIds,
        ]),
        [
            ['Standard edition', [cd]],
            ['Deluxe edition (18 tracks, 2026-05-03)', [first]],
            ['Deluxe edition (18 tracks, 2027-05-03)', [later]],
        ],
    );
});

test('a Release moved out of the Unknown edition stays moved after a refresh, and undoing the move restores the derived Edition', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        hopeRelease(digital),
        withoutTracks(hopeRelease(marigoldVinyl)),
        withoutTracks(hopeRelease(mintVinyl)),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const standard = editionOf(derived, cd);
    const unknown = editionOf(derived, marigoldVinyl);
    assert.equal(unknown.kind, 'unknown');

    const moved = await catalog.move(marigoldVinyl, standard.id);
    assert.equal(moved.status, 200, JSON.stringify(moved.body));
    await catalog.refresh();
    let editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ id, releaseIds, movedReleaseIds }) => [
            id,
            sorted(releaseIds),
            movedReleaseIds,
        ]),
        [
            [
                standard.id,
                sorted([cd, digital, marigoldVinyl]),
                [marigoldVinyl],
            ],
            [unknown.id, [mintVinyl], []],
        ],
    );

    assert.equal((await catalog.move(marigoldVinyl, null)).status, 200);
    editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ id, releaseIds, movedReleaseIds }) => [
            id,
            sorted(releaseIds),
            movedReleaseIds,
        ]),
        [
            [standard.id, sorted([cd, digital]), []],
            [unknown.id, sorted([marigoldVinyl, mintVinyl]), []],
        ],
    );
});

test('a renamed Edition keeps its name after a refresh, and undoing the rename restores the derived name', async (t) => {
    const deluxe = '00000000-0000-4000-8000-0000000000d1';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        {
            ...otherRelease(deluxe, {
                date: '2026-03-27',
                recordings: [
                    ...standardRecordings(),
                    ...recordingIds(3, 'd000'),
                ],
            }),
            disambiguation: 'DELUXE',
        },
    ]);
    await catalog.discover();
    const edition = editionOf(await catalog.editions(), deluxe);
    assert.equal(edition.name, 'Deluxe edition');

    const renamed = await catalog.rename(edition.id, '  Tour edition ');
    assert.equal(renamed.status, 200, JSON.stringify(renamed.body));
    await catalog.refresh();
    assert.deepEqual(
        (await catalog.editions()).map(({ id, kind, name, derivedName }) => [
            id,
            kind,
            name,
            derivedName,
        ]),
        [
            [
                editionOf(renamed.body.editions, cd).id,
                'standard',
                'Standard edition',
                'Standard edition',
            ],
            [edition.id, 'named', 'Tour edition', 'Deluxe edition'],
        ],
    );
    assert.deepEqual(
        (await catalog.selections()).editions.map(({ name }: Json) => name),
        ['Standard edition', 'Tour edition'],
    );

    assert.equal((await catalog.rename(edition.id, null)).status, 200);
    assert.deepEqual(
        (await catalog.editions()).map(({ name, derivedName }) => [
            name,
            derivedName,
        ]),
        [
            ['Standard edition', 'Standard edition'],
            ['Deluxe edition', 'Deluxe edition'],
        ],
    );
});

test('a Copy naming a moved Release follows it, and back when the move is undone', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const standard = editionOf(derived, cd);
    const unknown = editionOf(derived, marigoldVinyl);
    await catalog.select({
        list: 'library',
        selections: [
            {
                editionId: unknown.id,
                formats: null,
                releaseIds: [marigoldVinyl],
            },
        ],
    });
    await catalog.wish(unknown.id, ['vinyl']);

    await catalog.move(marigoldVinyl, standard.id);
    const counts = async () =>
        (await catalog.selections()).editions.map((edition: Json) => [
            edition.id,
            edition.libraryCount,
            edition.wishlistCount,
        ]);
    // The wish names no Release, so it keeps the emptied Unknown edition.
    assert.deepEqual(await counts(), [
        [standard.id, 1, 0],
        [unknown.id, 0, 1],
    ]);

    await catalog.move(marigoldVinyl, null);
    assert.deepEqual(await counts(), [
        [standard.id, 0, 0],
        [unknown.id, 1, 1],
    ]);
});

test('moving a Release back to its derived Edition removes the move', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
        withoutTracks(hopeRelease(mintVinyl)),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const unknown = editionOf(derived, marigoldVinyl);
    await catalog.move(marigoldVinyl, editionOf(derived, cd).id);
    const { body } = await catalog.move(marigoldVinyl, unknown.id);
    assert.deepEqual(editionOf(body.editions, marigoldVinyl).id, unknown.id);
    assert.deepEqual(
        body.editions.flatMap(
            ({ movedReleaseIds }: Edition) => movedReleaseIds,
        ),
        [],
    );
});

test('a Release moved out of an Edition that empties is not kept as an empty Edition', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const standard = editionOf(await catalog.editions(), cd);
    await catalog.move(marigoldVinyl, standard.id);
    await catalog.refresh();
    assert.deepEqual(
        (await catalog.editions()).map(({ id, releaseIds }) => [
            id,
            sorted(releaseIds),
        ]),
        [[standard.id, sorted([cd, marigoldVinyl])]],
    );
    await catalog.move(marigoldVinyl, null);
    assert.deepEqual(
        (await catalog.editions()).map(({ kind, releaseIds }) => [
            kind,
            releaseIds,
        ]),
        [
            ['standard', [cd]],
            ['unknown', [marigoldVinyl]],
        ],
    );
});

test('a rename to a name another Edition shows is refused, and one to the derived name removes the rename', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const unknown = editionOf(await catalog.editions(), marigoldVinyl);
    const taken = await catalog.rename(unknown.id, 'standard EDITION');
    assert.equal(taken.status, 400);
    assert.match(taken.body.error, /already called Standard edition/);
    assert.equal((await catalog.rename(unknown.id, ' ')).status, 400);

    await catalog.rename(unknown.id, 'Vinyl');
    const { body } = await catalog.rename(unknown.id, 'Unknown edition');
    assert.deepEqual(
        body.editions.map(({ name, derivedName }: Edition) => [
            name,
            derivedName,
        ]),
        [
            ['Standard edition', 'Standard edition'],
            ['Unknown edition', 'Unknown edition'],
        ],
    );
});

test('a Release cannot be moved to an Edition of another Album or that no longer exists', async (t) => {
    const catalog = await withCatalog(t, [hopeRelease(cd)]);
    await catalog.discover();
    const missing = await catalog.move(
        cd,
        '00000000-0000-4000-8000-00000000dead',
    );
    assert.equal(missing.status, 409);
    const unknownRelease = await catalog.move(
        '00000000-0000-4000-8000-00000000beef',
        editionOf(await catalog.editions(), cd).id,
    );
    assert.equal(unknownRelease.status, 404);
});

test('corrections with an invalid body or ID are refused with the reason', async (t) => {
    const catalog = await withCatalog(t, [hopeRelease(cd)]);
    await catalog.discover();
    const edition = editionOf(await catalog.editions(), cd);
    assert.deepEqual(await catalog.move('not-a-release', edition.id), {
        status: 400,
        body: { error: 'Invalid Release ID.' },
    });
    assert.deepEqual(await catalog.move(cd, 'not-an-edition'), {
        status: 400,
        body: { error: 'Choose an Edition.' },
    });
    assert.deepEqual(await catalog.rename('not-an-edition', 'Mine'), {
        status: 400,
        body: { error: 'Invalid Edition ID.' },
    });
    assert.deepEqual(await catalog.rename(edition.id, '  '), {
        status: 400,
        body: { error: 'Enter a name for the Edition.' },
    });
    const response = await releaseEditionRoute.PUT(
        new Request(`http://localhost/api/albums/x/releases/${cd}/edition`, {
            method: 'PUT',
            body: '{',
        }),
        { params: Promise.resolve({ id: 'x', releaseId: cd }) },
    );
    assert.deepEqual(
        [response.status, await response.json()],
        [400, { error: 'Invalid JSON.' }],
    );
    const album = await releaseEditionRoute.DELETE(
        new Request(`http://localhost/api/albums/x/releases/${cd}/edition`, {
            method: 'DELETE',
        }),
        { params: Promise.resolve({ id: 'x', releaseId: cd }) },
    );
    assert.deepEqual(
        [album.status, await album.json()],
        [400, { error: 'Invalid Album ID.' }],
    );
});

test('a tie for a stored Edition goes to the group of its own kind', async (t) => {
    const other = '00000000-0000-4000-8000-0000000000f1';
    const third = '00000000-0000-4000-8000-0000000000f2';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        otherRelease(other, {
            date: '2026-05-01',
            recordings: recordingIds(3, 'b000'),
        }),
        otherRelease(third, {
            date: '2026-05-01',
            recordings: recordingIds(4, 'c000'),
        }),
    ]);
    await catalog.discover();
    const unknown = editionOf(await catalog.editions(), other);
    assert.equal(unknown.kind, 'unknown');
    await catalog.select({
        list: 'library',
        selections: [{ editionId: unknown.id, formats: ['vinyl'] }],
    });

    // The first Release gains every Standard recording, so it becomes an
    // Expanded edition; each group shares one Release with the Unknown one.
    catalog.state.releases = [
        hopeRelease(cd),
        otherRelease(other, {
            date: '2026-05-01',
            recordings: [...standardRecordings(), ...recordingIds(2, 'b000')],
        }),
        otherRelease(third, {
            date: '2026-05-01',
            recordings: recordingIds(4, 'c000'),
        }),
    ];
    await catalog.refresh();
    const editions = await catalog.editions();
    assert.equal(editionOf(editions, third).id, unknown.id);
    assert.equal(editionOf(editions, other).kind, 'expanded');
    assert.deepEqual(
        (await catalog.selections()).editions
            .filter((edition: Json) => edition.libraryCount)
            .map((edition: Json) => [edition.id, edition.kind]),
        [[unknown.id, 'unknown']],
    );
});

function deluxeRelease(id: string): Json {
    return {
        ...otherRelease(id, {
            date: '2026-03-27',
            recordings: [...standardRecordings(), ...recordingIds(3, 'd000')],
        }),
        disambiguation: 'DELUXE',
    };
}

test('a Release moved to a collector-made Edition stays there after a refresh, and the emptied Edition is kept', async (t) => {
    const deluxe = '00000000-0000-4000-8000-0000000000d1';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        deluxeRelease(deluxe),
        withoutTracks(hopeRelease(marigoldVinyl)),
        withoutTracks(hopeRelease(mintVinyl)),
    ]);
    await catalog.discover();
    const unknown = editionOf(await catalog.editions(), marigoldVinyl);

    const made = await catalog.make(marigoldVinyl, '  Bandcamp download ');
    assert.equal(made.status, 201, JSON.stringify(made.body));
    await catalog.refresh();
    const shown = async () =>
        (await catalog.editions()).map(
            ({ kind, name, derivedName, releaseIds, movedReleaseIds }) => [
                kind,
                name,
                derivedName,
                releaseIds,
                movedReleaseIds,
            ],
        );
    // After the named Editions, before Unknown.
    assert.deepEqual(await shown(), [
        ['standard', 'Standard edition', 'Standard edition', [cd], []],
        ['named', 'Deluxe edition', 'Deluxe edition', [deluxe], []],
        [
            'collector',
            'Bandcamp download',
            'Bandcamp download',
            [marigoldVinyl],
            [marigoldVinyl],
        ],
        ['unknown', 'Unknown edition', 'Unknown edition', [mintVinyl], []],
    ]);
    const collector = editionOf(await catalog.editions(), marigoldVinyl);

    // Undoing the move empties it; derivation keeps it, and a new Release
    // without a tracklist goes to the Unknown edition, not into it.
    await catalog.move(marigoldVinyl, null);
    catalog.state.releases = [
        ...catalog.state.releases,
        withoutTracks(hopeRelease(secondDigital)),
    ];
    await catalog.refresh();
    const editions = await catalog.editions();
    assert.deepEqual(
        editions.map(({ id, kind, releaseIds }) => [
            id,
            kind,
            sorted(releaseIds),
        ]),
        [
            [editionOf(editions, cd).id, 'standard', [cd]],
            [editionOf(editions, deluxe).id, 'named', [deluxe]],
            [collector.id, 'collector', []],
            [
                unknown.id,
                'unknown',
                sorted([marigoldVinyl, mintVinyl, secondDigital]),
            ],
        ],
    );

    // Moving a Release into it again is an ordinary move.
    const again = await catalog.move(mintVinyl, collector.id);
    assert.equal(again.status, 200);
    assert.equal(editionOf(again.body.editions, mintVinyl).id, collector.id);
});

test('a collector-made Edition takes a trimmed name of 1 to 100 characters that no other Edition shows, and can be renamed', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
        withoutTracks(hopeRelease(mintVinyl)),
    ]);
    await catalog.discover();
    const taken = await catalog.make(marigoldVinyl, 'unknown EDITION');
    assert.equal(taken.status, 400);
    assert.match(taken.body.error, /already called Unknown edition/);
    assert.equal((await catalog.make(marigoldVinyl, '  ')).status, 400);
    assert.equal(
        (await catalog.make(marigoldVinyl, 'x'.repeat(101))).status,
        400,
    );
    assert.equal(
        (
            await catalog.make(
                '00000000-0000-4000-8000-00000000beef',
                'Bandcamp download',
            )
        ).status,
        404,
    );
    assert.equal(
        (await catalog.editions()).some(({ kind }) => kind === 'collector'),
        false,
    );

    const { body } = await catalog.make(marigoldVinyl, 'Bandcamp download');
    const collector = editionOf(body.editions, marigoldVinyl);
    const unknown = editionOf(body.editions, mintVinyl);
    assert.equal(
        (await catalog.make(mintVinyl, 'BANDCAMP download')).status,
        400,
    );
    assert.equal(
        (await catalog.rename(unknown.id, 'Bandcamp Download')).status,
        400,
    );

    const renamed = await catalog.rename(collector.id, ' Bandcamp FLAC ');
    assert.equal(renamed.status, 200, JSON.stringify(renamed.body));
    await catalog.refresh();
    assert.deepEqual(
        (await catalog.editions())
            .filter(({ kind }) => kind === 'collector')
            .map(({ name, derivedName }) => [name, derivedName]),
        [['Bandcamp FLAC', 'Bandcamp FLAC']],
    );
});

test('a collector-made Edition can be deleted only while no Release, Copy or wish uses it', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const standard = editionOf(await catalog.editions(), cd);
    const { body } = await catalog.make(marigoldVinyl, 'Bandcamp download');
    const collector = editionOf(body.editions, marigoldVinyl);

    const withRelease = await catalog.remove(collector.id);
    assert.equal(withRelease.status, 409);
    assert.match(withRelease.body.error, /Move its Releases out/);

    await catalog.move(marigoldVinyl, null);
    await catalog.wish(collector.id, ['digital']);
    const withWish = await catalog.remove(collector.id);
    assert.equal(withWish.status, 409);
    assert.match(withWish.body.error, /Library or Wishlist/);

    await catalog.unwish(collector.id);
    assert.equal((await catalog.remove(standard.id)).status, 400);
    const deleted = await catalog.remove(collector.id);
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
    assert.deepEqual(
        deleted.body.editions.map(({ kind }: Edition) => kind),
        ['standard', 'unknown'],
    );
    assert.equal((await catalog.remove(collector.id)).status, 409);
});

/** A Release with a tracklist that shares nothing with the Standard one. */
function unrelatedRelease(id: string, prefix: string, date: string): Json {
    return otherRelease(id, { date, recordings: recordingIds(3, prefix) });
}

test('whole-Edition Copies and wishes of an emptied Unknown edition move to the Edition that is Unknown now', async (t) => {
    const other = '00000000-0000-4000-8000-0000000004a0';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
        otherRelease(other, {
            date: '2026-06-01',
            recordings: [...standardRecordings(), ...recordingIds(2, 'a100')],
        }),
    ]);
    await catalog.discover();
    const discovered = await catalog.editions();
    const unknown = editionOf(discovered, marigoldVinyl);
    const expanded = editionOf(discovered, other);
    assert.equal(expanded.kind, 'expanded');
    await catalog.select({
        list: 'library',
        selections: [
            { editionId: unknown.id, formats: ['vinyl', 'cd'] },
            { editionId: expanded.id, formats: ['vinyl'] },
        ],
    });
    await catalog.wish(unknown.id, ['cassette']);
    await catalog.wish(expanded.id, ['vinyl']);

    // The vinyl's tracks are listed now, and the other Release turns out to
    // have an unrelated tracklist: its Edition becomes the Unknown one.
    catalog.state.releases = [
        hopeRelease(cd),
        hopeRelease(marigoldVinyl),
        unrelatedRelease(other, 'a200', '2026-06-01'),
    ];
    await catalog.refresh();
    assert.deepEqual(
        (await catalog.editions()).map(({ id, name }) => [id, name]),
        [
            [editionOf(discovered, cd).id, 'Standard edition'],
            [expanded.id, 'Unknown edition'],
        ],
    );
    // Every Copy is kept; the two wishes become one for both Formats.
    const [, selection] = (await catalog.selections()).editions;
    assert.deepEqual(sorted(selection.libraryFormats), ['cd', 'vinyl']);
    assert.equal(selection.libraryCopyCount, 3);
    assert.deepEqual(selection.wishlistFormats, ['vinyl', 'cassette']);
    assert.equal(selection.wishlistCount, 1);
});

test('a wish for any Format stays one when a wish of the same kind joins it', async (t) => {
    const other = '00000000-0000-4000-8000-0000000004a0';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
        otherRelease(other, {
            date: '2026-06-01',
            recordings: [...standardRecordings(), ...recordingIds(2, 'a100')],
        }),
    ]);
    await catalog.discover();
    const discovered = await catalog.editions();
    await catalog.wish(editionOf(discovered, marigoldVinyl).id, []);
    await catalog.wish(editionOf(discovered, other).id, ['vinyl']);
    catalog.state.releases = [
        hopeRelease(cd),
        hopeRelease(marigoldVinyl),
        unrelatedRelease(other, 'a200', '2026-06-01'),
    ];
    await catalog.refresh();
    const [, selection] = (await catalog.selections()).editions;
    assert.deepEqual(selection.wishlistFormats, []);
    assert.equal(selection.wishlistCount, 1);
});

test('a whole-Edition Copy and wish stay Standard when their Standard group becomes Unknown', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        hopeRelease(digital),
    ]);
    await catalog.discover();
    const [standard] = await catalog.editions();
    assert.ok(standard);
    await catalog.select({
        list: 'library',
        selections: [
            { editionId: standard.id, formats: ['cd'], releaseIds: [digital] },
        ],
    });
    await catalog.wish(standard.id, ['vinyl']);

    // An earlier Official Release brings another Standard tracklist.
    const earlier = '00000000-0000-4000-8000-0000000004b0';
    catalog.state.releases = [
        ...catalog.state.releases,
        unrelatedRelease(earlier, 'b100', '2025-01-01'),
    ];
    await catalog.refresh();
    const editions = await catalog.editions();
    assert.equal(editionOf(editions, cd).id, standard.id);
    assert.equal(editionOf(editions, cd).kind, 'unknown');
    // The Copy that names a Release stays with it.
    assert.deepEqual(
        (await catalog.selections()).editions.map((edition: Json) => [
            edition.id,
            edition.name,
            edition.libraryFormats,
            edition.wishlistFormats,
            edition.libraryCount,
        ]),
        [
            [
                editionOf(editions, earlier).id,
                'Standard edition',
                ['cd'],
                ['vinyl'],
                1,
            ],
            [standard.id, 'Unknown edition', null, null, 1],
        ],
    );
});

test('a save from a page opened before the Editions were derived again is refused and writes nothing', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        hopeRelease(digital),
    ]);
    await catalog.discover();
    const [standard] = await catalog.editions();
    assert.ok(standard);
    const draft = {
        list: 'library',
        madeFrom: await madeFrom(hopeId),
        selections: [{ editionId: standard.id, formats: ['cd'] }],
    };
    const target = {
        type: 'edition',
        editionId: standard.id,
        kind: standard.kind,
    };
    await catalog.select(draft);
    await catalog.wish(standard.id, ['cd']);

    // An earlier Official Release takes the Standard kind, and the entry
    // follows the kind to its Edition.
    catalog.state.releases = [
        ...catalog.state.releases,
        unrelatedRelease(
            '00000000-0000-4000-8000-0000000004b0',
            'b100',
            '2025-01-01',
        ),
    ];
    await catalog.refresh();
    const saved = await catalog.selections();
    const entries = async () => [
        await listSelectedAlbums('library'),
        await listSelectedAlbums('wishlist'),
    ];
    const before = await entries();
    assert.deepEqual(
        before.map((list) => list.length),
        [1, 1],
    );

    for (const save of [
        () => catalog.save(draft),
        () => changeWish('PUT', hopeId, { target, formats: [] }),
        () => changeWish('DELETE', hopeId, { target }),
    ]) {
        const refused = await save();
        assert.equal(refused.status, 409);
        const body = await refused.json();
        assert.equal(body.code, 'editions-changed');
        assert.match(body.error, /Editions .* changed.*choose again/iu);
        assert.deepEqual(await catalog.selections(), saved);
        assert.deepEqual(await entries(), before);
    }
});

test('a save from a page opened before the Album had any Editions is refused', async (t) => {
    const catalog = await withCatalog(t, [
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    const draft = {
        list: 'library',
        madeFrom: await madeFrom(hopeId),
        selections: [{ editionId: null, formats: ['cd'] }],
    };
    await catalog.discover();
    for (const refused of [
        await catalog.save(draft),
        await changeWish('PUT', hopeId, {
            target: { type: 'edition', editionId: null, kind: 'unknown' },
            formats: ['cd'],
        }),
    ]) {
        assert.equal(refused.status, 409);
        assert.equal((await refused.json()).code, 'editions-changed');
    }
    for (const list of ['library', 'wishlist'] as const)
        assert.deepEqual(await listSelectedAlbums(list), []);
});

test('a save goes through when only the name of an Edition changed since the dialog opened', async (t) => {
    const catalog = await withCatalog(t, [hopeRelease(cd)]);
    await catalog.discover();
    const [standard] = await catalog.editions();
    assert.ok(standard);
    const draft = {
        list: 'library',
        madeFrom: await madeFrom(hopeId),
        selections: [{ editionId: standard.id, formats: ['cd'] }],
    };
    await catalog.rename(standard.id, 'Marigold');
    const [saved] = (await catalog.select(draft)).editions;
    assert.deepEqual([saved.name, saved.libraryFormats], ['Marigold', ['cd']]);
});

test('a save that does not say what its draft was made from is refused', async (t) => {
    const catalog = await withCatalog(t, [hopeRelease(cd)]);
    await catalog.discover();
    const response = await catalog.save({
        list: 'library',
        madeFrom: undefined,
        selections: [],
    });
    assert.equal(response.status, 400);
});

test('a Copy naming a Release that left the Album keeps its Edition, with the note and a name of its own', async (t) => {
    const other = '00000000-0000-4000-8000-0000000004c0';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        otherRelease(other, {
            date: '2026-06-01',
            recordings: [...standardRecordings(), ...recordingIds(2, 'c100')],
        }),
    ]);
    await catalog.discover();
    const discovered = await catalog.editions();
    const standard = editionOf(discovered, cd);
    await catalog.select({
        list: 'library',
        selections: [
            { editionId: standard.id, formats: ['vinyl'], releaseIds: [cd] },
        ],
    });
    const unlisted = async () =>
        (await catalog.selections()).editions.map((edition: Json) => [
            edition.id,
            edition.name,
            edition.libraryFormats,
            edition.libraryCount,
            edition.movedReleases,
        ]);
    assert.deepEqual(await unlisted(), [
        [standard.id, 'Standard edition', ['vinyl'], 2, []],
        [
            editionOf(discovered, other).id,
            'Expanded edition (+2 tracks)',
            null,
            0,
            [],
        ],
    ]);

    const elsewhere = '00000000-0000-4000-8000-0000000004d0';
    // The CD belongs to another Album now, so this one no longer lists it.
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        const connection = orm.em.getConnection();
        await connection.execute(
            "insert into saved_albums (id, title, artist, credits) values (?, 'Other Album', 'RAYE', '[]')",
            [elsewhere],
        );
        await connection.execute(
            'update catalog_releases set album_id = ?, edition_id = null where id = ?',
            [elsewhere, cd],
        );
    } finally {
        await orm.close();
    }
    catalog.state.releases = catalog.state.releases.slice(1);
    // The other Release is the Standard one now. A second refresh changes
    // nothing more.
    for (let run = 0; run < 2; run += 1) {
        await catalog.refresh();
        assert.deepEqual(await unlisted(), [
            [
                editionOf(discovered, other).id,
                'Standard edition',
                ['vinyl'],
                1,
                [],
            ],
            [
                standard.id,
                'Standard edition 2',
                null,
                1,
                [
                    {
                        copies: 1,
                        wishes: 0,
                        album: { id: elsewhere, title: 'Other Album' },
                    },
                ],
            ],
        ]);
    }
});

test('an emptied named Edition that a Copy keeps does not share its name with another Edition', async (t) => {
    const first = '00000000-0000-4000-8000-0000000004e0';
    const second = '00000000-0000-4000-8000-0000000004f0';
    const named = (id: string, prefix: string, disambiguation: string) => ({
        ...otherRelease(id, {
            date: '2026-06-01',
            recordings: [...standardRecordings(), ...recordingIds(2, prefix)],
        }),
        disambiguation,
    });
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        named(first, 'd100', 'Anniversary'),
        named(second, 'd200', 'Deluxe'),
    ]);
    await catalog.discover();
    const discovered = await catalog.editions();
    const anniversary = editionOf(discovered, first);
    await catalog.select({
        list: 'library',
        selections: [{ editionId: anniversary.id, formats: ['cd'] }],
    });
    catalog.state.releases = [
        hopeRelease(cd),
        { ...hopeRelease(cd), id: first },
        named(second, 'd200', 'Anniversary'),
    ];
    for (let run = 0; run < 2; run += 1) {
        await catalog.refresh();
        assert.deepEqual(
            (await catalog.selections()).editions.map((edition: Json) => [
                edition.id,
                edition.name,
                edition.libraryFormats,
                edition.movedReleases,
            ]),
            [
                [editionOf(discovered, cd).id, 'Standard edition', null, []],
                [
                    editionOf(discovered, second).id,
                    'Anniversary edition',
                    null,
                    [],
                ],
                [anniversary.id, 'Anniversary edition 2', ['cd'], []],
            ],
        );
    }
});

/** The Editions both the Album page and the collection editors list. */
async function shownNames(
    catalog: Awaited<ReturnType<typeof withCatalog>>,
): Promise<string[]> {
    const names = (await catalog.editions()).map(({ name }) => name);
    assert.deepEqual(
        (await catalog.selections()).editions.map(({ name }: Json) => name),
        names,
    );
    return names;
}

test('a renamed Edition is hidden while empty and keeps its rename when its Release moves back', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const unknown = editionOf(derived, marigoldVinyl);
    await catalog.rename(unknown.id, 'Marigold');

    const moved = await catalog.move(marigoldVinyl, editionOf(derived, cd).id);
    assert.deepEqual(
        moved.body.editions.map(({ name }: Edition) => name),
        ['Standard edition'],
    );
    await catalog.refresh();
    assert.deepEqual(await shownNames(catalog), ['Standard edition']);

    const undone = await catalog.move(marigoldVinyl, null);
    const back = editionOf(undone.body.editions, marigoldVinyl);
    assert.deepEqual(
        [back.id, back.name, back.derivedName],
        [unknown.id, 'Marigold', 'Unknown edition'],
    );
    assert.deepEqual(await shownNames(catalog), [
        'Standard edition',
        'Marigold',
    ]);
});

test('a renamed Edition without Releases is shown while a Copy keeps it, and hidden after', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const unknown = editionOf(derived, marigoldVinyl);
    await catalog.rename(unknown.id, 'Marigold');
    await catalog.select({
        list: 'library',
        selections: [{ editionId: unknown.id, formats: ['vinyl'] }],
    });
    await catalog.move(marigoldVinyl, editionOf(derived, cd).id);
    assert.deepEqual(await shownNames(catalog), [
        'Standard edition',
        'Marigold',
    ]);
    await catalog.select({
        list: 'library',
        selections: [],
        confirmedCopyIds: await copyIds(hopeId),
    });
    assert.deepEqual(await shownNames(catalog), ['Standard edition']);
});

test('undoing a move between named Editions gives each its own Edition and rename back', async (t) => {
    const deluxe = '00000000-0000-4000-8000-0000000000d1';
    const anniversary = '00000000-0000-4000-8000-0000000000d2';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        deluxeRelease(deluxe),
        {
            ...otherRelease(anniversary, {
                date: '2026-03-27',
                recordings: [
                    ...standardRecordings(),
                    ...recordingIds(2, 'd300'),
                ],
            }),
            disambiguation: 'Anniversary',
        },
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const deluxeEdition = editionOf(derived, deluxe);
    const anniversaryEdition = editionOf(derived, anniversary);
    await catalog.rename(deluxeEdition.id, 'Tour edition');
    await catalog.move(deluxe, anniversaryEdition.id);
    assert.deepEqual(await shownNames(catalog), [
        'Standard edition',
        'Anniversary edition',
    ]);

    const { body } = await catalog.move(deluxe, null);
    assert.deepEqual(
        body.editions
            .slice(1)
            .map(({ id, name, releaseIds }: Edition) => [id, name, releaseIds]),
        [
            [anniversaryEdition.id, 'Anniversary edition', [anniversary]],
            [deluxeEdition.id, 'Tour edition', [deluxe]],
        ],
    );
});

test('an empty renamed Edition is found again after its derived name gained a track count', async (t) => {
    const deluxe = '00000000-0000-4000-8000-0000000000d1';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        deluxeRelease(deluxe),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const edition = editionOf(derived, deluxe);
    await catalog.rename(edition.id, 'Tour edition');
    await catalog.move(deluxe, editionOf(derived, cd).id);
    catalog.state.releases = [
        ...catalog.state.releases,
        {
            ...otherRelease('00000000-0000-4000-8000-0000000000d2', {
                date: '2026-03-27',
                recordings: [
                    ...standardRecordings(),
                    ...recordingIds(5, 'd400'),
                ],
            }),
            disambiguation: 'Deluxe',
        },
    ];
    await catalog.refresh();
    assert.deepEqual(await shownNames(catalog), [
        'Standard edition',
        'Deluxe edition (22 tracks)',
    ]);

    const { body } = await catalog.move(deluxe, null);
    const back = editionOf(body.editions, deluxe);
    assert.deepEqual(
        [back.id, back.name, back.derivedName],
        [edition.id, 'Tour edition', 'Deluxe edition (20 tracks)'],
    );
});

test('the name of a hidden Edition can be given to another, which ends the old rename', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const standard = editionOf(derived, cd);
    await catalog.rename(editionOf(derived, marigoldVinyl).id, 'Marigold');
    await catalog.move(marigoldVinyl, standard.id);

    const renamed = await catalog.rename(standard.id, 'marigold');
    assert.equal(renamed.status, 200, JSON.stringify(renamed.body));
    assert.deepEqual(await shownNames(catalog), ['marigold']);
    await catalog.move(marigoldVinyl, null);
    assert.deepEqual(await shownNames(catalog), [
        'marigold',
        'Unknown edition',
    ]);
});

test('saving to the Unknown edition uses a hidden one only while no Edition is shown', async (t) => {
    const catalog = await withCatalog(t, []);
    await catalog.discover();
    const toUnknown = {
        list: 'library',
        selections: [{ editionId: null, formats: ['vinyl'] }],
    };
    const [unknown] = (await catalog.select(toUnknown)).editions;
    await catalog.rename(unknown.id, 'Marigold');
    await catalog.select({
        list: 'library',
        selections: [],
        confirmedCopyIds: await copyIds(hopeId),
    });
    assert.deepEqual(await shownNames(catalog), []);
    const [again] = (await catalog.select(toUnknown)).editions;
    assert.deepEqual([again.id, again.name], [unknown.id, 'Marigold']);

    // With a Standard edition shown and the Unknown one hidden, the save
    // comes from a page that is out of date.
    await catalog.select({
        list: 'library',
        selections: [],
        confirmedCopyIds: await copyIds(hopeId),
    });
    catalog.state.releases = [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ];
    await catalog.discover();
    const editions = await catalog.editions();
    const other = editionOf(editions, marigoldVinyl);
    await catalog.rename(other.id, 'Vinyl');
    await catalog.move(marigoldVinyl, editionOf(editions, cd).id);
    const response = await catalog.save(toUnknown);
    assert.equal(response.status, 409);
});

/** The shown name of each Edition by the first of its Releases. */
function namesByRelease(editions: Edition[]): Record<string, string> {
    return Object.fromEntries(
        editions.flatMap(({ releaseIds: [first], name }) =>
            first ? [[first, name]] : [],
        ),
    );
}

const deluxeId = '00000000-0000-4000-8000-0000000000d1';

test('a derived name that matches a rename gets its track count, and loses it when the rename is undone', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const unknown = editionOf(await catalog.editions(), marigoldVinyl);
    await catalog.rename(unknown.id, 'deluxe Edition');
    catalog.state.releases.push(deluxeRelease(deluxeId));
    let deluxe: string | undefined;
    // A second refresh changes nothing more.
    for (let run = 0; run < 2; run += 1) {
        await catalog.refresh();
        const editions = await catalog.editions();
        assert.deepEqual(namesByRelease(editions), {
            [cd]: 'Standard edition',
            [deluxeId]: 'Deluxe edition (20 tracks)',
            [marigoldVinyl]: 'deluxe Edition',
        });
        deluxe ??= editionOf(editions, deluxeId).id;
        assert.equal(editionOf(editions, deluxeId).id, deluxe);
    }

    const { body } = await catalog.rename(unknown.id, null);
    assert.deepEqual(namesByRelease(body.editions), {
        [cd]: 'Standard edition',
        [deluxeId]: 'Deluxe edition',
        [marigoldVinyl]: 'Unknown edition',
    });
    assert.equal(editionOf(body.editions, deluxeId).id, deluxe);
});

test('a derived name that matches a collector-made Edition gets its track count, until that Edition is deleted', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const made = await catalog.make(marigoldVinyl, 'Deluxe edition');
    const collector = editionOf(made.body.editions, marigoldVinyl);
    catalog.state.releases.push(deluxeRelease(deluxeId));
    await catalog.refresh();
    assert.deepEqual(namesByRelease(await catalog.editions()), {
        [cd]: 'Standard edition',
        [deluxeId]: 'Deluxe edition (20 tracks)',
        [marigoldVinyl]: 'Deluxe edition',
    });

    await catalog.move(marigoldVinyl, null);
    const { body } = await catalog.remove(collector.id);
    assert.deepEqual(namesByRelease(body.editions), {
        [cd]: 'Standard edition',
        [deluxeId]: 'Deluxe edition',
        [marigoldVinyl]: 'Unknown edition',
    });
});

test('a derived name whose details also match collector names gets a Disc title, the Format, the country, the date, then a number', async (t) => {
    const thirdVinyl = '00000000-0000-4000-8000-000000000541';
    const bonus = '00000000-0000-4000-8000-000000000540';
    const taken: [string, string][] = [
        [marigoldVinyl, 'Expanded edition (+1 track)'],
        [secondDigital, 'Expanded edition (+1 track, Acoustic EP)'],
        [thirdVinyl, 'Expanded edition (+1 track, CD)'],
        [mintVinyl, 'Expanded edition (+1 track, Japan)'],
        [digital, 'Expanded edition (+1 track, 2026-04-01)'],
    ];
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        ...taken.map(([id]) =>
            withoutTracks({
                ...hopeRelease(id === thirdVinyl ? mintVinyl : id),
                id,
            }),
        ),
    ]);
    await catalog.discover();
    for (const [id, name] of taken)
        assert.equal((await catalog.make(id, name)).status, 201);
    catalog.state.releases.push(
        withDiscTitles(
            bonusRelease(bonus, 'a100', { country: 'JP', date: '2026-04-01' }),
            ['Acoustic EP'],
        ),
    );
    await catalog.refresh();
    const name = async () => editionOf(await catalog.editions(), bonus).name;
    assert.equal(await name(), 'Expanded edition 2 (+1 track)');

    // Each name the collector gives up is used again.
    for (const [id, freed] of taken.toReversed()) {
        const collector = editionOf(await catalog.editions(), id);
        await catalog.rename(collector.id, `Download ${id}`);
        assert.equal(await name(), freed);
    }
});

test('a hidden rename does not count as a collector name until its Edition returns', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const unknown = editionOf(derived, marigoldVinyl);
    await catalog.rename(unknown.id, 'Deluxe edition');
    await catalog.move(marigoldVinyl, editionOf(derived, cd).id);
    catalog.state.releases.push(deluxeRelease(deluxeId));
    await catalog.refresh();
    assert.deepEqual(await shownNames(catalog), [
        'Standard edition',
        'Deluxe edition',
    ]);

    // A page from before the move cannot save a wish to the hidden Edition.
    const refused = await wishForEdition(hopeId, unknown.id, ['vinyl']);
    assert.equal(refused.status, 409);
    assert.deepEqual(await shownNames(catalog), [
        'Standard edition',
        'Deluxe edition',
    ]);

    const { body } = await catalog.move(marigoldVinyl, null);
    assert.deepEqual(namesByRelease(body.editions), {
        [cd]: 'Standard edition',
        [deluxeId]: 'Deluxe edition (20 tracks)',
        [marigoldVinyl]: 'Deluxe edition',
    });
    assert.equal(editionOf(body.editions, marigoldVinyl).id, unknown.id);
});

test('an Edition told apart from a collector name keeps its identity while its only Release is moved away', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
        deluxeRelease(deluxeId),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const deluxe = editionOf(derived, deluxeId);
    await catalog.rename(deluxe.id, 'Tour edition');
    await catalog.make(marigoldVinyl, 'Deluxe edition');
    await catalog.rename(deluxe.id, null);
    await catalog.select({
        list: 'library',
        selections: [{ editionId: deluxe.id, formats: ['cd'] }],
    });
    const copies = async () =>
        (await catalog.selections()).editions
            .filter((edition: Json) => edition.libraryCount)
            .map((edition: Json) => [edition.id, edition.name]);
    assert.deepEqual(await copies(), [
        [deluxe.id, 'Deluxe edition (20 tracks)'],
    ]);

    await catalog.move(deluxeId, editionOf(derived, cd).id);
    await catalog.refresh();
    const { body } = await catalog.move(deluxeId, null);
    assert.equal(editionOf(body.editions, deluxeId).id, deluxe.id);
    assert.deepEqual(await copies(), [
        [deluxe.id, 'Deluxe edition (20 tracks)'],
    ]);
});

test('the Standard edition is told apart by its track count and the Unknown edition by a number, also in the Library', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
        withoutTracks(hopeRelease(mintVinyl)),
        withoutTracks(hopeRelease(digital)),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const standard = editionOf(derived, cd);
    const unknown = editionOf(derived, digital);
    // The derived names are free while the Editions show others.
    await catalog.rename(standard.id, 'Original');
    await catalog.rename(unknown.id, 'Leftovers');
    await catalog.make(marigoldVinyl, 'Standard edition');
    await catalog.make(mintVinyl, 'Unknown edition');
    await catalog.rename(standard.id, null);
    await catalog.rename(unknown.id, null);
    assert.deepEqual(namesByRelease(await catalog.editions()), {
        [cd]: 'Standard edition (17 tracks)',
        [marigoldVinyl]: 'Standard edition',
        [mintVinyl]: 'Unknown edition',
        [digital]: 'Unknown edition 2',
    });

    await catalog.select({
        list: 'library',
        selections: [{ editionId: standard.id, formats: ['cd'] }],
    });
    assert.deepEqual(
        (await listSelectedAlbums('library')).map(
            ({ editionName }) => editionName,
        ),
        ['Standard edition (17 tracks)'],
    );
});

test('an emptied Edition that a Copy keeps is told apart from a collector name', async (t) => {
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        withoutTracks(hopeRelease(marigoldVinyl)),
        deluxeRelease(deluxeId),
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const deluxe = editionOf(derived, deluxeId);
    await catalog.select({
        list: 'library',
        selections: [{ editionId: deluxe.id, formats: ['cd'] }],
    });
    // The Deluxe Release turns out to have the Standard tracklist.
    catalog.state.releases[2] = { ...hopeRelease(cd), id: deluxeId };
    await catalog.refresh();
    await catalog.rename(deluxe.id, 'Tour edition');
    await catalog.make(marigoldVinyl, 'Deluxe edition');
    const { body } = await catalog.rename(deluxe.id, null);
    assert.deepEqual(
        body.editions.map(({ name }: Edition) => name),
        ['Standard edition', 'Deluxe edition 2', 'Deluxe edition'],
    );
});

/** A Release whose last tracks repeat the first of its recordings. */
function repeatingRelease(
    id: string,
    recordings: string[],
    repeats: number,
    disambiguation: string | null = null,
): Json {
    return {
        ...otherRelease(id, {
            date: '2026-06-01',
            recordings: [...recordings, ...recordings.slice(0, repeats)],
        }),
        disambiguation,
    };
}

test('an Edition name counts the tracks its Release cards show, repeated recordings included', async (t) => {
    const bonus = '00000000-0000-4000-8000-0000000000d2';
    const expanded = '00000000-0000-4000-8000-0000000000d3';
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        repeatingRelease(
            deluxeId,
            [...standardRecordings(), ...recordingIds(3, 'd500')],
            2,
            'Deluxe',
        ),
        repeatingRelease(
            bonus,
            [...standardRecordings(), ...recordingIds(8, 'd600')],
            0,
            'Deluxe',
        ),
        repeatingRelease(
            expanded,
            [...standardRecordings(), ...recordingIds(1, 'd700')],
            1,
        ),
    ]);
    const { body } = await catalog.discover();
    assert.deepEqual(
        Object.fromEntries(
            body.releases.map(({ id, trackCount }: Json) => [id, trackCount]),
        ),
        { [cd]: 17, [deluxeId]: 22, [bonus]: 25, [expanded]: 19 },
    );
    assert.deepEqual(namesByRelease(await catalog.editions()), {
        [cd]: 'Standard edition',
        [deluxeId]: 'Deluxe edition (22 tracks)',
        [bonus]: 'Deluxe edition (25 tracks)',
        [expanded]: 'Expanded edition (+2 tracks)',
    });
});

test('an Expanded edition without more tracks than the Standard edition is named by all its tracks', async (t) => {
    const expanded = '00000000-0000-4000-8000-0000000000d3';
    const catalog = await withCatalog(t, [
        {
            ...repeatingRelease(cd, standardRecordings(), 3),
            date: '2026-03-27',
        },
        repeatingRelease(
            expanded,
            [...standardRecordings(), ...recordingIds(1, 'd700')],
            0,
        ),
    ]);
    await catalog.discover();
    assert.deepEqual(namesByRelease(await catalog.editions()), {
        [cd]: 'Standard edition',
        [expanded]: 'Expanded edition (18 tracks)',
    });
});

test('an Edition whose Releases differ in tracks has the count most of them show, the lowest on a tie', async (t) => {
    const second = '00000000-0000-4000-8000-0000000000d2';
    const third = '00000000-0000-4000-8000-0000000000d3';
    const recordings = [...standardRecordings(), ...recordingIds(1, 'd700')];
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        repeatingRelease(deluxeId, recordings, 2),
        repeatingRelease(second, recordings, 0),
    ]);
    await catalog.discover();
    assert.equal(
        editionOf(await catalog.editions(), second).name,
        'Expanded edition (+1 track)',
    );
    catalog.state.releases.push(repeatingRelease(third, recordings, 2));
    await catalog.refresh();
    assert.equal(
        editionOf(await catalog.editions(), second).name,
        'Expanded edition (+3 tracks)',
    );
});

/** Stores Editions as before 24/11, which counted recordings, not tracks. */
async function storeRecordingCounts(
    editions: { id: string; name: string; count: number }[],
): Promise<void> {
    const orm = await MikroORM.init(
        createDatabaseConfig(process.env.DISCFOLIO_CONFIG_DIR!),
    );
    try {
        for (const { id, name, count } of editions)
            await orm.em
                .fork()
                .execute(
                    'update editions set name = ?, track_count = ? where id = ?',
                    [name, count, id],
                    'run',
                );
    } finally {
        await orm.close();
    }
}

for (const first of ['a refresh', 'undoing the move'])
    test(`Editions stored with recording counts keep their renames, Copies and wishes when ${first} derives them first`, async (t) => {
        // The first Deluxe tracklist has as many tracks as the second has
        // recordings, so the old count of one is the new count of the other.
        const bonus = '00000000-0000-4000-8000-0000000000d2';
        const expanded = '00000000-0000-4000-8000-0000000000d3';
        const catalog = await withCatalog(t, [
            hopeRelease(cd),
            repeatingRelease(
                deluxeId,
                [...standardRecordings(), ...recordingIds(3, 'd500')],
                2,
                'Deluxe',
            ),
            repeatingRelease(
                bonus,
                [...standardRecordings(), ...recordingIds(5, 'd600')],
                2,
                'Deluxe',
            ),
            repeatingRelease(
                expanded,
                [...standardRecordings(), ...recordingIds(1, 'd700')],
                1,
            ),
        ]);
        await catalog.discover();
        const derived = await catalog.editions();
        const ids = Object.fromEntries(
            [cd, deluxeId, bonus, expanded].map((id) => [
                id,
                editionOf(derived, id).id,
            ]),
        );
        await catalog.rename(ids[deluxeId]!, 'Tour edition');
        await catalog.rename(ids[bonus]!, 'Box set');
        await catalog.select({
            list: 'library',
            selections: [{ editionId: ids[bonus], formats: ['cd'] }],
        });
        await catalog.wish(ids[expanded]!, ['cd']);
        const moved = [deluxeId, bonus, expanded];
        for (const id of moved) await catalog.move(id, ids[cd]!);
        await storeRecordingCounts([
            {
                id: ids[deluxeId]!,
                name: 'Deluxe edition (20 tracks)',
                count: 20,
            },
            { id: ids[bonus]!, name: 'Deluxe edition (22 tracks)', count: 22 },
            {
                id: ids[expanded]!,
                name: 'Expanded edition (+1 track)',
                count: 18,
            },
        ]);

        if (first === 'a refresh') await catalog.refresh();
        for (const id of moved) await catalog.move(id, null);
        const editions = await catalog.editions();
        assert.deepEqual(
            moved.map((id) => {
                const {
                    id: found,
                    name,
                    derivedName,
                } = editionOf(editions, id);
                return [found, name, derivedName];
            }),
            [
                [ids[deluxeId], 'Tour edition', 'Deluxe edition (22 tracks)'],
                [ids[bonus], 'Box set', 'Deluxe edition (24 tracks)'],
                [
                    ids[expanded],
                    'Expanded edition (+2 tracks)',
                    'Expanded edition (+2 tracks)',
                ],
            ],
        );
        const saved = (await catalog.selections()).editions;
        assert.equal(
            saved.find(({ id }: Json) => id === ids[bonus]).libraryCount,
            1,
        );
        assert.deepEqual(
            saved.find(({ id }: Json) => id === ids[expanded]).wishlistFormats,
            ['cd'],
        );
    });

test('an Edition stored with its recording count is found after the others count tracks', async (t) => {
    const other = '00000000-0000-4000-8000-0000000000d2';
    const deluxe = repeatingRelease(
        deluxeId,
        [...standardRecordings(), ...recordingIds(3, 'd500')],
        2,
        'Deluxe',
    );
    // Its Edition has tracks counted, so most of the Album's Editions do.
    const expanded = repeatingRelease(
        '00000000-0000-4000-8000-0000000000d3',
        [...standardRecordings(), ...recordingIds(1, 'd700')],
        1,
    );
    const catalog = await withCatalog(t, [hopeRelease(cd), expanded, deluxe]);
    await catalog.discover();
    const edition = editionOf(await catalog.editions(), deluxeId);
    await catalog.rename(edition.id, 'Tour edition');
    // The Release has the Standard tracklist for a while.
    catalog.state.releases = [
        hopeRelease(cd),
        expanded,
        { ...hopeRelease(cd), id: deluxeId },
    ];
    await catalog.refresh();
    await storeRecordingCounts([
        { id: edition.id, name: 'Deluxe edition', count: 20 },
    ]);
    await catalog.refresh();
    catalog.state.releases = [
        hopeRelease(cd),
        expanded,
        deluxe,
        repeatingRelease(
            other,
            [...standardRecordings(), ...recordingIds(8, 'd600')],
            0,
            'Deluxe',
        ),
    ];
    await catalog.refresh();
    const found = editionOf(await catalog.editions(), deluxeId);
    assert.deepEqual([found.id, found.name], [edition.id, 'Tour edition']);
});

// Three Releases of The Shins' Port of Morrow, recorded from MusicBrainz:
// the CD with the Standard tracklist, and a digital and a 2-CD Release that
// add four recordings each, none of them the same.
const portOfMorrowReleases: { releases: Json[] } = JSON.parse(
    readFileSync(
        join(
            import.meta.dirname,
            'fixtures',
            'musicbrainz',
            'port-of-morrow-releases.json',
        ),
        'utf8',
    ),
);
const morrowStandard = '20bbcaf2-39d1-4469-b71f-323c81b84fac';
const morrowDigital = '94476f7c-ce18-4249-bc2b-adbcef8895fc';
const morrowAcoustic = '191d6c3e-2f2a-4961-abc3-d10bda2c1b80';
const morrowNames = {
    [morrowStandard]: 'Standard edition',
    [morrowAcoustic]: 'Expanded edition (+4 tracks, Acoustic EP)',
    [morrowDigital]: 'Expanded edition (+4 tracks, Digital)',
};
/** What the two Expanded editions were called before 43/02. */
const formerMorrowNames = {
    [morrowAcoustic]: 'Expanded edition (+4 tracks, 2012-03-20)',
    [morrowDigital]: 'Expanded edition (+4 tracks, 2012-03-16)',
};

function withPortOfMorrow(t: TestContext) {
    return withCatalog(
        t,
        structuredClone(portOfMorrowReleases.releases),
        'Port of Morrow',
    );
}

/** The Release with its tracks on as many Discs as titles, one on each later Disc. */
function withDiscTitles(
    release: Json,
    titles: (string | null)[],
    format = 'CD',
): Json {
    const [medium] = release.media as Json[];
    assert.ok(medium);
    const tracks = medium.tracks as Json[];
    const first = tracks.length - titles.length + 1;
    return {
        ...release,
        media: titles.map((title, index) => ({
            position: index + 1,
            format,
            title,
            tracks: index
                ? [tracks[first + index - 1]]
                : tracks.slice(0, first),
        })),
    };
}

test('the Expanded editions of Port of Morrow are told apart by their extra Disc and their Format', async (t) => {
    const catalog = await withPortOfMorrow(t);
    await catalog.discover();
    assert.deepEqual(namesByRelease(await catalog.editions()), morrowNames);
});

type Bonus = {
    titles?: (string | null)[];
    format?: string;
    country?: string | null;
    date?: string | null;
};

/**
 * The names of Editions with one more track than the Standard edition, in the
 * order given: one Release each, from Japan in April, May and so on.
 */
async function bonusNames(
    t: TestContext,
    bonuses: Bonus[],
    { standard = hopeRelease(cd), disambiguation = '' } = {},
): Promise<string[]> {
    const ids = bonuses.map(
        (_, index) => `00000000-0000-4000-8000-0000000006${index}0`,
    );
    const catalog = await withCatalog(t, [
        standard,
        ...bonuses.map((bonus, index) => ({
            ...withDiscTitles(
                otherRelease(ids[index]!, {
                    date:
                        bonus.date === undefined
                            ? `2026-0${index + 4}-01`
                            : bonus.date,
                    recordings: [
                        ...standardRecordings(),
                        ...recordingIds(1, `b${index}00`),
                    ],
                }),
                bonus.titles ?? [null],
                bonus.format,
            ),
            country: bonus.country === undefined ? 'JP' : bonus.country,
            disambiguation,
        })),
    ]);
    await catalog.discover();
    const names = namesByRelease(await catalog.editions());
    return ids.map((id) => names[id]!);
}

const apartCases: [string, Bonus[], string[]][] = [
    [
        'with the same Disc title by their Format',
        [
            { titles: [null, 'Demos'] },
            { titles: [null, 'demos'], format: '12" Vinyl' },
        ],
        ['CD', 'Vinyl/LP'],
    ],
    [
        'with the same Disc title and Format by the country',
        [
            { titles: [null, 'Demos'] },
            { titles: [null, 'Demos'], country: 'GB' },
        ],
        ['Japan', 'United Kingdom'],
    ],
    [
        'by the Disc title that the others do not have',
        [
            { titles: [null, 'Demos', 'Live'] },
            { titles: [null, 'Demos', 'B-sides'] },
        ],
        ['Live', 'B-sides'],
    ],
    [
        'by the title of a later Disc rather than the first',
        [{ titles: ['The Album', 'Demos'] }, { format: 'Digital Media' }],
        ['Demos', 'Digital'],
    ],
    [
        'without a detail of their own by the date, beside one with a Disc title',
        [{ titles: [null, 'Demos'] }, {}, {}],
        ['Demos', '2026-05-01', '2026-06-01'],
    ],
    [
        'of mixed Formats by the country, beside one with a Disc title',
        [{ titles: [null, 'Demos'] }, { format: 'SACD + DVD' }],
        ['Demos', 'Japan'],
    ],
];
for (const [title, bonuses, expected] of apartCases)
    test(`Editions with the same name are told apart ${title}`, async (t) => {
        assert.deepEqual(
            await bonusNames(t, bonuses),
            expected.map((detail) => `Expanded edition (+1 track, ${detail})`),
        );
    });

test('an Edition without a detail, country or date keeps its name beside one with a Disc title', async (t) => {
    assert.deepEqual(
        await bonusNames(t, [
            { titles: [null, 'Demos'] },
            { format: 'Other', country: null, date: null },
        ]),
        ['Expanded edition (+1 track, Demos)', 'Expanded edition (+1 track)'],
    );
});

test('a Disc title of the Standard edition does not tell another Edition apart', async (t) => {
    assert.deepEqual(
        await bonusNames(
            t,
            [
                { titles: ['Act I', 'act II'] },
                { titles: [null], format: 'Digital Media' },
            ],
            {
                standard: withDiscTitles(hopeRelease(cd), ['Act I', 'Act II']),
            },
        ),
        [
            'Expanded edition (+1 track, CD)',
            'Expanded edition (+1 track, Digital)',
        ],
    );
});

for (const repeated of [
    'Deluxe Edition',
    'DELUXE',
    'This Music May Contain Hope',
    'This Music May Contain Hope. (Deluxe Edition)',
])
    test(`the Disc title "${repeated}" does not tell a Deluxe edition of that Album apart`, async (t) => {
        assert.deepEqual(
            await bonusNames(
                t,
                [
                    { titles: [null, repeated] },
                    { titles: [null, 'Deluxe demos'] },
                ],
                { disambiguation: 'Deluxe' },
            ),
            [
                'Deluxe edition (18 tracks, CD)',
                'Deluxe edition (18 tracks, Deluxe demos)',
            ],
        );
    });

/** Stores the names that the Editions had before 43/02. */
async function storeFormerNames(
    editions: Edition[],
    names: Record<string, string>,
): Promise<void> {
    await storeRecordingCounts(
        Object.entries(names).map(([releaseId, name]) => ({
            id: editionOf(editions, releaseId).id,
            name,
            count: 14,
        })),
    );
}

test('deriving again renames the Editions stored with the former names and keeps what hangs on them', async (t) => {
    const catalog = await withPortOfMorrow(t);
    await catalog.discover();
    const before = await catalog.editions();
    const acoustic = editionOf(before, morrowAcoustic);
    const digitalEdition = editionOf(before, morrowDigital);
    await catalog.select({
        list: 'library',
        selections: [{ editionId: acoustic.id, formats: ['cd'] }],
    });
    await catalog.wish(digitalEdition.id, ['digital']);
    assert.equal(
        (
            await changeWish('PUT', hopeId, {
                target: { type: 'album' },
                formats: ['vinyl'],
            })
        ).status,
        200,
    );
    await catalog.rename(digitalEdition.id, 'With the videos');
    await catalog.move(
        morrowStandard,
        editionOf(await catalog.editions(), morrowAcoustic).id,
    );
    await storeFormerNames(before, formerMorrowNames);
    assert.equal(
        editionOf(await catalog.editions(), morrowAcoustic).name,
        formerMorrowNames[morrowAcoustic],
    );
    const entries = async () => {
        const { editions, entries: saved } = await catalog.selections();
        return {
            saved,
            editions: editions.map(
                ({ id, kind, libraryFormats, wishlistFormats }: Json) => ({
                    id,
                    kind,
                    libraryFormats,
                    wishlistFormats,
                }),
            ),
        };
    };
    const saved = await entries();
    const draft = {
        list: 'library',
        madeFrom: await madeFrom(hopeId),
        selections: [{ editionId: acoustic.id, formats: ['cd', 'vinyl'] }],
    };

    await catalog.refresh();
    assert.deepEqual(await entries(), saved);
    const after = await catalog.editions();
    const shown = editionOf(after, morrowAcoustic);
    assert.deepEqual(
        [shown.id, shown.name, shown.movedReleaseIds],
        [acoustic.id, morrowNames[morrowAcoustic], [morrowStandard]],
    );
    const renamed = editionOf(after, morrowDigital);
    assert.deepEqual(
        [renamed.id, renamed.name, renamed.derivedName],
        [digitalEdition.id, 'With the videos', morrowNames[morrowDigital]],
    );
    // A dialog opened before the names changed still saves.
    await catalog.select(draft);
});

for (const first of ['a refresh', 'undoing the move'])
    test(`emptied Editions stored with the former names are found again when ${first} derives them first`, async (t) => {
        const catalog = await withPortOfMorrow(t);
        await catalog.discover();
        const derived = await catalog.editions();
        const standard = editionOf(derived, morrowStandard);
        const moved = [morrowAcoustic, morrowDigital];
        const ids = moved.map((id) => editionOf(derived, id).id);
        await catalog.select({
            list: 'library',
            selections: [{ editionId: ids[0], formats: ['cd'] }],
        });
        await catalog.wish(ids[1]!, ['digital']);
        for (const id of moved) await catalog.move(id, standard.id);
        await storeFormerNames(derived, formerMorrowNames);

        if (first === 'a refresh') await catalog.refresh();
        for (const id of moved) await catalog.move(id, null);
        const editions = await catalog.editions();
        assert.deepEqual(
            moved.map((id) => editionOf(editions, id).id),
            ids,
        );
        assert.deepEqual(namesByRelease(editions), morrowNames);
        const saved = (await catalog.selections()).editions;
        assert.deepEqual(
            ids.map((id) => {
                const { libraryFormats, wishlistFormats } = saved.find(
                    (edition: Json) => edition.id === id,
                );
                return [libraryFormats, wishlistFormats];
            }),
            [
                [['cd'], null],
                [null, ['digital']],
            ],
        );
    });

test('an emptied Edition is found again when its Disc title has brackets and ends in a number', async (t) => {
    const title = 'Live (at the Hall) 2';
    const other = '00000000-0000-4000-8000-0000000000d2';
    const deluxe = withDiscTitles(deluxeRelease(deluxeId), [null, title]);
    const catalog = await withCatalog(t, [
        hopeRelease(cd),
        deluxe,
        {
            ...otherRelease(other, {
                date: '2026-03-27',
                recordings: [
                    ...standardRecordings(),
                    ...recordingIds(3, 'd300'),
                ],
            }),
            disambiguation: 'Deluxe',
        },
    ]);
    await catalog.discover();
    const derived = await catalog.editions();
    const edition = editionOf(derived, deluxeId);
    assert.equal(edition.name, `Deluxe edition (20 tracks, ${title})`);
    await catalog.select({
        list: 'library',
        selections: [{ editionId: edition.id, formats: ['cd'] }],
    });
    await catalog.move(deluxeId, editionOf(derived, cd).id);
    // The other one turns out to have the Standard tracklist, so that the
    // name needs no details any more.
    catalog.state.releases[2] = { ...hopeRelease(cd), id: other };
    await catalog.refresh();
    const { body } = await catalog.move(deluxeId, null);
    const found = editionOf(body.editions, deluxeId);
    assert.deepEqual([found.id, found.name], [edition.id, 'Deluxe edition']);
});

// The former name of one of these Editions is the present name of another.
for (const names of ['present', 'former'])
    for (const order of ['first to last', 'last to first'])
        test(`emptied Editions stored with their ${names} names do not swap their Copies when their moves are undone ${order}`, async (t) => {
            const ids = ['600', '610', '620'].map(
                (end) => `00000000-0000-4000-8000-000000000${end}`,
            );
            const [demos, second, third] = ids.map((id, index) =>
                bonusRelease(id, `b${index + 1}00`, {
                    country: 'JP',
                    date: '2026-04-01',
                }),
            );
            const withDemos = withDiscTitles(demos!, [null, 'Demos']);
            const others = [hopeRelease(cd), second!, third!];
            // Its Edition is stored last, as its tracks become known last.
            const catalog = await withCatalog(t, [
                withoutTracks(structuredClone(withDemos)),
                ...others,
            ]);
            await catalog.discover();
            catalog.state.releases = [withDemos, ...others];
            await catalog.refresh();
            const derived = await catalog.editions();
            const present = [
                'Expanded edition (+1 track, Demos)',
                'Expanded edition (+1 track)',
                'Expanded edition 2 (+1 track)',
            ];
            assert.deepEqual(
                ids.map((id) => editionOf(derived, id).name),
                present,
            );
            const stored = ids.map((id) => editionOf(derived, id).id);
            const formats = ['cd', 'vinyl', 'cassette'];
            await catalog.select({
                list: 'library',
                selections: stored.map((editionId, index) => ({
                    editionId,
                    formats: [formats[index]],
                })),
            });
            for (const id of ids)
                await catalog.move(id, editionOf(derived, cd).id);
            if (names === 'former')
                await storeRecordingCounts(
                    [
                        'Expanded edition (+1 track)',
                        'Expanded edition 2 (+1 track)',
                        'Expanded edition 3 (+1 track)',
                    ].map((name, index) => ({
                        id: stored[index]!,
                        name,
                        count: 18,
                    })),
                );

            const undone = order === 'first to last' ? ids : ids.toReversed();
            for (const id of undone) await catalog.move(id, null);
            const editions = await catalog.editions();
            const saved = (await catalog.selections()).editions;
            assert.deepEqual(
                ids.map((id) => {
                    const { id: edition, name } = editionOf(editions, id);
                    const { libraryFormats } = saved.find(
                        (item: Json) => item.id === edition,
                    );
                    return [edition, name, libraryFormats];
                }),
                ids.map((_, index) => [
                    stored[index],
                    present[index],
                    [formats[index]],
                ]),
            );
        });
