import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { CachedArtworkEntity } from '@/db/entities';
import { cachedAlbumArtwork } from '@/library/artwork';
import {
    deleteEdition,
    listCachedCatalogReleases,
    listEditions,
    makeEdition,
    moveRelease,
    renameEdition,
} from '@/library/editions';
import { refreshSavedAlbum } from '@/library/refresh';
import {
    discoverReleasePage,
    storedDiscovery,
} from '@/library/release-discovery';
import {
    listEditionSelections,
    removeScopedCollection,
    saveEditionSelections,
} from '@/library/selections';
import { draftEditions } from './support/draft-editions.ts';

// MusicBrainz moves a Release to another Release Group, and both Albums are
// saved.

type Json = Record<string, unknown>;

const oldAlbum = '00000000-0000-4000-8000-000000000001';
const newAlbum = '00000000-0000-4000-8000-000000000002';
const moving = '00000000-0000-4000-8000-000000000011';
const staying = '00000000-0000-4000-8000-000000000012';
const native = '00000000-0000-4000-8000-000000000021';

/** A Release of the Release Group, with tracks of `recordings`. */
function release(id: string, group: string, recordings: number[]): Json {
    return {
        id,
        title: `Release ${id.slice(-2)}`,
        status: 'Official',
        date: '2001-01-01',
        'artist-credit': [],
        'label-info': [],
        'release-group': { id: group, 'primary-type': 'Album' },
        media: [
            {
                position: 1,
                format: 'CD',
                'track-count': recordings.length,
                tracks: recordings.map((recording) => ({
                    title: `Track ${recording}`,
                    recording: {
                        id: `00000000-0000-4000-9000-${String(recording).padStart(12, '0')}`,
                    },
                })),
            },
        ],
    };
}

/** Serves the Releases in `listed` by Release Group, with a fresh database. */
async function withCatalog(t: TestContext) {
    t.mock.method(console, 'warn', () => undefined);
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'release-album-move-'),
    );
    const listed: Record<string, Json[]> = {
        [oldAlbum]: [
            release(moving, oldAlbum, [1, 2]),
            release(staying, oldAlbum, [1, 2, 3]),
        ],
        [newAlbum]: [release(native, newAlbum, [7, 8])],
    };
    const server = createServer((request, response) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        if (url.pathname.includes('front-250')) {
            response.writeHead(404).end();
            return;
        }
        response.setHeader('Content-Type', 'application/json');
        const releases =
            listed[url.searchParams.get('release-group') ?? ''] ?? [];
        response.end(
            JSON.stringify(
                url.pathname.startsWith('/release-group/')
                    ? {
                          id: url.pathname.split('/')[2],
                          title: 'Album',
                          'primary-type': 'Album',
                          'artist-credit': [
                              {
                                  name: 'Artist',
                                  joinphrase: '',
                                  artist: {
                                      id: '00000000-0000-4000-8000-000000000090',
                                      name: 'Artist',
                                  },
                              },
                          ],
                      }
                    : {
                          'release-count': releases.length,
                          'release-offset': 0,
                          releases,
                      },
            ),
        );
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const url = `http://127.0.0.1:${address.port}/`;
    const settings = {
        DISCFOLIO_CONFIG_DIR: directory,
        DISCFOLIO_MUSICBRAINZ_URL: url,
        DISCFOLIO_ARTWORK_URL: url,
    };
    const previous = Object.keys(settings).map(
        (name) => [name, process.env[name]] as const,
    );
    Object.assign(process.env, settings);
    t.after(async () => {
        for (const [name, value] of previous)
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        await new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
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
        listed,
        /** MusicBrainz moves the Release to the other Release Group. */
        moveTo(album: string) {
            const other = album === newAlbum ? oldAlbum : newAlbum;
            listed[other] = listed[other]!.filter(({ id }) => id !== moving);
            listed[album]!.unshift(release(moving, album, [1, 2]));
        },
    };
}

const discover = (album: string) => discoverReleasePage(album, 0, null);

async function refresh(album: string) {
    let result = await refreshSavedAlbum(album);
    while (result.next) result = await refreshSavedAlbum(album, result.next);
    return result;
}

/** The Album's Editions as name and Release IDs. */
async function editions(album: string): Promise<[string, string[]][]> {
    return (await listEditions(album)).editions.map((edition) => [
        edition.name,
        edition.releaseIds,
    ]);
}

async function editionIdOf(album: string, releaseId: string): Promise<string> {
    const edition = (await listEditions(album)).editions.find((item) =>
        item.releaseIds.includes(releaseId),
    );
    assert.ok(edition);
    return edition.id;
}

async function select(
    album: string,
    list: 'library' | 'wishlist',
    releaseId: string,
) {
    await saveEditionSelections(album, {
        list,
        draftEditions: await draftEditions(album),
        selections: [
            {
                editionId: await editionIdOf(album, releaseId),
                formats: null,
                removeWish: false,
                releaseIds: [releaseId],
                removeWishReleaseIds: [],
            },
        ],
        removeReleaseIds: [],
        confirmRemoval: false,
    });
}

/** The Album's Editions with their entry counts and whether they have the note. */
async function entries(album: string) {
    return (await listEditionSelections(album)).editions.map((edition) => [
        edition.name,
        edition.libraryCount,
        edition.wishlistCount,
        edition.releasesUnlisted,
    ]);
}

for (const [how, relist] of [
    ['discovery', discover],
    ['refresh', refresh],
] as const) {
    test(`${how} moves a Release to the Album that lists it now, and both derive their Editions again`, async (t) => {
        const catalog = await withCatalog(t);
        await discover(oldAlbum);
        await discover(newAlbum);
        assert.deepEqual(await editions(oldAlbum), [
            ['Standard edition', [moving]],
            ['Expanded edition (+1 track)', [staying]],
        ]);

        catalog.moveTo(newAlbum);
        assert.equal((await relist(newAlbum)).incomplete, false);
        assert.deepEqual(await editions(oldAlbum), [
            ['Standard edition', [staying]],
        ]);
        assert.deepEqual(
            (await editions(newAlbum)).flatMap(([, ids]) => ids).toSorted(),
            [moving, native],
        );
        assert.equal((await storedDiscovery(oldAlbum)).fresh, true);
    });

    test(`${how} leaves a Copy and a wish naming the moved Release in their old Album, whose Edition has the note`, async (t) => {
        const catalog = await withCatalog(t);
        await discover(oldAlbum);
        await discover(newAlbum);
        await select(oldAlbum, 'library', moving);

        catalog.moveTo(newAlbum);
        await relist(newAlbum);
        assert.deepEqual(await entries(oldAlbum), [
            ['Standard edition', 0, 0, false],
            ['Standard edition 2', 1, 0, true],
        ]);
        const selections = await listEditionSelections(oldAlbum);
        assert.deepEqual(selections.libraryReleaseIds, [moving]);
        assert.equal((await listEditionSelections(newAlbum)).hasLibrary, false);

        // It is back with its Release when that returns.
        catalog.moveTo(oldAlbum);
        await relist(oldAlbum);
        assert.deepEqual(await entries(oldAlbum), [
            ['Standard edition', 1, 0, false],
            ['Expanded edition (+1 track)', 0, 0, false],
        ]);

        await select(newAlbum, 'wishlist', native);
        catalog.listed[oldAlbum]!.push(release(native, oldAlbum, [7, 8]));
        catalog.listed[newAlbum] = [];
        await relist(oldAlbum);
        assert.deepEqual(await entries(newAlbum), [
            ['Standard edition', 0, 1, true],
        ]);
    });
}

test('two Albums that both list a Release settle on the one MusicBrainz says it belongs to', async (t) => {
    const catalog = await withCatalog(t);
    await discover(oldAlbum);
    await discover(newAlbum);
    // As when the old Release Group was merged into the new one: both list
    // the Release as one of the new Group.
    const moved = release(moving, newAlbum, [1, 2]);
    catalog.listed[oldAlbum]![0] = moved;
    catalog.listed[newAlbum]!.unshift(moved);
    await refresh(newAlbum);
    for (let run = 0; run < 2; run += 1) {
        const page = await discover(oldAlbum);
        assert.equal(page.incomplete, false);
        assert.deepEqual(
            page.releases.map(({ id }) => id),
            [staying],
        );
        await refresh(oldAlbum);
        await refresh(newAlbum);
        assert.deepEqual(await editions(oldAlbum), [
            ['Standard edition', [staying]],
        ]);
    }
});

test('a Release whose Release Group is missing from the answer stays where it is, and the discovery is incomplete', async (t) => {
    const catalog = await withCatalog(t);
    await discover(oldAlbum);
    await discover(newAlbum);
    catalog.listed[newAlbum]!.unshift({
        ...release(moving, newAlbum, [1, 2]),
        'release-group': { 'primary-type': 'Album' },
    });
    assert.equal((await discover(newAlbum)).incomplete, true);
    assert.deepEqual(await editions(oldAlbum), [
        ['Standard edition', [moving]],
        ['Expanded edition (+1 track)', [staying]],
    ]);
});

test('a discovery that no longer lists a Release leaves it in its Album', async (t) => {
    const catalog = await withCatalog(t);
    await discover(oldAlbum);
    catalog.moveTo(newAlbum);
    await discover(oldAlbum);
    await refresh(oldAlbum);
    assert.deepEqual(await editions(oldAlbum), [
        ['Standard edition', [moving]],
        ['Expanded edition (+1 track)', [staying]],
    ]);
});

test('a moved Release keeps its cover', async (t) => {
    const catalog = await withCatalog(t);
    await discover(oldAlbum);
    await discover(newAlbum);
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        await orm.em.fork().insert(CachedArtworkEntity, {
            source: `release:${moving}`,
            contentType: 'image/png',
            data: 'cover',
        });
    } finally {
        await orm.close();
    }
    const oldEdition = await editionIdOf(oldAlbum, moving);
    await select(oldAlbum, 'library', moving);
    catalog.moveTo(newAlbum);
    await refresh(newAlbum);
    const cover = await cachedAlbumArtwork(
        newAlbum,
        await editionIdOf(newAlbum, moving),
    );
    assert.equal(cover?.data, 'cover');
    // The Edition it left no longer shows it.
    assert.equal(await cachedAlbumArtwork(oldAlbum, oldEdition), null);
});

test("a collector's move of a Release waits in the old Album, without holding its Edition there", async (t) => {
    const catalog = await withCatalog(t);
    await discover(oldAlbum);
    await discover(newAlbum);
    await makeEdition(oldAlbum, moving, 'Tour edition');
    const made = await editionIdOf(oldAlbum, moving);

    catalog.moveTo(newAlbum);
    await refresh(newAlbum);
    const { releases } = await listCachedCatalogReleases(newAlbum, 0);
    assert.equal(releases.find(({ id }) => id === moving)?.editionMoved, false);
    assert.deepEqual(await editions(oldAlbum), [
        ['Standard edition', [staying]],
        ['Tour edition', []],
    ]);
    // Undoing a move in the new Album has nothing to undo.
    await moveRelease(newAlbum, moving, null);

    catalog.moveTo(oldAlbum);
    await refresh(oldAlbum);
    assert.equal(await editionIdOf(oldAlbum, moving), made);

    catalog.moveTo(newAlbum);
    await refresh(newAlbum);
    await deleteEdition(oldAlbum, made);
    assert.deepEqual(await editions(oldAlbum), [
        ['Standard edition', [staying]],
    ]);
});

/**
 * The collector moves a Release from the Standard edition to the derived
 * Deluxe edition, and MusicBrainz moves both Releases of the Deluxe edition
 * to the new Album. Returns the Deluxe edition's ID.
 */
async function emptyDeluxeWithMove(
    catalog: Awaited<ReturnType<typeof withCatalog>>,
) {
    const deluxe = (group: string) => ({
        ...release(native, group, [1, 2, 3, 4]),
        disambiguation: 'Deluxe',
    });
    const inOldAlbum = [
        release(moving, oldAlbum, [1, 2]),
        release(staying, oldAlbum, [1, 2]),
        deluxe(oldAlbum),
    ];
    catalog.listed[oldAlbum] = inOldAlbum;
    catalog.listed[newAlbum] = [];
    await discover(oldAlbum);
    const deluxeId = await editionIdOf(oldAlbum, native);
    await moveRelease(oldAlbum, moving, deluxeId);

    catalog.listed[oldAlbum] = [inOldAlbum[1]!];
    catalog.listed[newAlbum] = [
        release(moving, newAlbum, [1, 2]),
        deluxe(newAlbum),
    ];
    await discover(newAlbum);
    return {
        deluxeId,
        async bringBack() {
            catalog.listed[oldAlbum] = inOldAlbum;
            catalog.listed[newAlbum] = [];
            await discover(oldAlbum);
        },
    };
}

/** The names of the Editions the Album page and the collection editors list. */
async function shownNames(album: string): Promise<string[]> {
    const names = (await editions(album)).map(([name]) => name);
    assert.deepEqual(
        (await entries(album)).map(([name]) => name),
        names,
    );
    return names;
}

test("a collector's move into a derived Edition that empties waits for the Release, without showing the Edition", async (t) => {
    const catalog = await withCatalog(t);
    const { deluxeId, bringBack } = await emptyDeluxeWithMove(catalog);
    assert.deepEqual(await shownNames(oldAlbum), ['Standard edition']);
    await refresh(oldAlbum);
    assert.deepEqual(await shownNames(oldAlbum), ['Standard edition']);

    await bringBack();
    assert.equal(await editionIdOf(oldAlbum, moving), deluxeId);
    assert.equal(await editionIdOf(oldAlbum, native), deluxeId);
    assert.deepEqual(await shownNames(oldAlbum), [
        'Standard edition',
        'Deluxe edition',
    ]);
});

test('an Edition kept for a waiting move stays hidden when a move in the new Album replaces that move', async (t) => {
    const catalog = await withCatalog(t);
    await emptyDeluxeWithMove(catalog);
    await makeEdition(newAlbum, moving, 'Tour edition');
    assert.deepEqual(await shownNames(oldAlbum), ['Standard edition']);
});

test('giving its derived name to another Edition keeps a waiting move', async (t) => {
    const catalog = await withCatalog(t);
    const { deluxeId, bringBack } = await emptyDeluxeWithMove(catalog);
    await renameEdition(
        oldAlbum,
        await editionIdOf(oldAlbum, staying),
        'Deluxe edition',
    );
    await bringBack();
    assert.equal(await editionIdOf(oldAlbum, moving), deluxeId);
    assert.deepEqual(await shownNames(oldAlbum), [
        'Deluxe edition',
        'Deluxe edition (4 tracks)',
    ]);
});

for (const [how, removeLast] of [
    [
        'its card',
        (list: 'library' | 'wishlist', editionId: string) =>
            removeScopedCollection(oldAlbum, {
                list,
                editionId,
                confirmRemoval: true,
            }),
    ],
    [
        'the dialog',
        async (list: 'library' | 'wishlist') =>
            saveEditionSelections(oldAlbum, {
                list,
                draftEditions: await draftEditions(oldAlbum),
                selections: [],
                removeReleaseIds: [moving],
                confirmRemoval: true,
            }),
    ],
] as const)
    for (const list of ['library', 'wishlist'] as const)
        test(`an Edition kept for a ${list} entry is not shown after the entry is removed with ${how}`, async (t) => {
            const catalog = await withCatalog(t);
            await discover(oldAlbum);
            await discover(newAlbum);
            await select(oldAlbum, list, moving);
            catalog.moveTo(newAlbum);
            await discover(newAlbum);
            const kept = (await listEditionSelections(oldAlbum)).editions.find(
                (edition) => edition.releasesUnlisted,
            );
            assert.ok(kept);

            const { editions: left } = await removeLast(list, kept.id);
            assert.deepEqual(
                left.map(({ name }) => name),
                ['Standard edition'],
            );
            assert.deepEqual(await shownNames(oldAlbum), ['Standard edition']);
        });

test('removing the last entry keeps a collector-made Edition, and an Album without Releases can be saved to again', async (t) => {
    const catalog = await withCatalog(t);
    await discover(oldAlbum);
    await makeEdition(oldAlbum, moving, 'Tour edition');
    await select(oldAlbum, 'library', moving);
    const made = await editionIdOf(oldAlbum, moving);
    await moveRelease(oldAlbum, moving, null);
    await select(oldAlbum, 'library', moving);
    await removeScopedCollection(oldAlbum, {
        list: 'library',
        confirmRemoval: true,
    });
    assert.ok(
        (await listEditions(oldAlbum)).editions.some(({ id }) => id === made),
    );

    catalog.listed[newAlbum] = [];
    await discover(newAlbum);
    const save = async (
        editionId: string | null,
        openedWith?: Awaited<ReturnType<typeof draftEditions>>,
    ) =>
        saveEditionSelections(newAlbum, {
            list: 'library',
            draftEditions: openedWith ?? (await draftEditions(newAlbum)),
            selections: [
                {
                    editionId,
                    formats: ['cd'],
                    removeWish: false,
                    releaseIds: [],
                    removeWishReleaseIds: [],
                },
            ],
            removeReleaseIds: [],
            confirmRemoval: false,
        });
    const removeAll = () =>
        removeScopedCollection(newAlbum, {
            list: 'library',
            confirmRemoval: true,
        });
    const [unknown] = (await save(null)).editions;
    assert.ok(unknown);
    assert.deepEqual((await removeAll()).editions, []);
    assert.equal((await save(null)).editions[0]?.id, unknown.id);
    // A dialog that still shows the Edition is outdated once it is hidden.
    await removeAll();
    await assert.rejects(
        save(unknown.id, [{ id: unknown.id, kind: 'unknown' }]),
        { status: 409 },
    );
    await assert.rejects(save(unknown.id), { status: 409 });
});

for (const [how, keep] of [
    ['Copy naming a Release', async () => select(oldAlbum, 'library', moving)],
    [
        "collector's move",
        async (unknownId: string) => {
            await moveRelease(oldAlbum, staying, unknownId);
        },
    ],
] as const)
    test(`a new Standard edition does not take over an Unknown edition kept for a ${how} that moved to another Album`, async (t) => {
        const catalog = await withCatalog(t);
        const later = '00000000-0000-4000-8000-000000000013';
        catalog.listed[oldAlbum] = [
            release(moving, oldAlbum, []),
            release(staying, oldAlbum, [1, 2]),
        ];
        await discover(oldAlbum);
        const unknownId = await editionIdOf(oldAlbum, moving);
        await keep(unknownId);

        catalog.listed[oldAlbum] = [];
        catalog.listed[newAlbum] = [
            release(moving, newAlbum, []),
            release(staying, newAlbum, [1, 2]),
        ];
        await discover(newAlbum);
        catalog.listed[oldAlbum] = [
            // The earliest, so that it stays Standard when the others return.
            { ...release(later, oldAlbum, [5, 6]), date: '2000-01-01' },
        ];
        await discover(oldAlbum);
        assert.notEqual(await editionIdOf(oldAlbum, later), unknownId);

        catalog.listed[oldAlbum].push(
            release(moving, oldAlbum, []),
            release(staying, oldAlbum, [1, 2]),
        );
        await discover(oldAlbum);
        assert.equal(await editionIdOf(oldAlbum, moving), unknownId);
    });
