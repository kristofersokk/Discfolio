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
import * as selectionsRoute from '@/app/api/albums/[id]/selections/route';
import {
    changeReleaseCollection,
    listEditionSelections,
    removeScopedCollection,
    removeWish,
    saveEditionSelections,
    saveWish,
} from '@/library/selections';
import { copyIds, madeFrom } from './support/made-from.ts';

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
    if (list === 'wishlist') {
        await saveWish(album, { target: { type: 'release', releaseId } });
        return;
    }
    await saveEditionSelections(album, {
        list,
        madeFrom: await madeFrom(album),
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
        confirmedCopyIds: [],
    });
}

/** The Album's Editions with their entry counts and whether they have the note. */
async function entries(album: string) {
    return (await listEditionSelections(album)).editions.map((edition) => [
        edition.name,
        edition.libraryCount,
        edition.wishlistCount,
        edition.movedReleases.length > 0,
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
    const pngData = 'iVBORw0KGgo=';
    const catalog = await withCatalog(t);
    await discover(oldAlbum);
    await discover(newAlbum);
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        await orm.em.fork().insert(CachedArtworkEntity, {
            source: `release:${moving}`,
            contentType: 'image/png',
            data: pngData,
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
    assert.equal(cover?.data, pngData);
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

for (const [how, list, removeLast] of [
    [
        'its card',
        'library',
        async (editionId: string) =>
            removeScopedCollection(oldAlbum, {
                list: 'library',
                editionId,
                confirmedCopyIds: await copyIds(oldAlbum),
            }),
    ],
    [
        'the dialog',
        'library',
        async () =>
            saveEditionSelections(oldAlbum, {
                list: 'library',
                madeFrom: await madeFrom(oldAlbum),
                selections: [],
                removeReleaseIds: [moving],
                confirmedCopyIds: await copyIds(oldAlbum),
            }),
    ],
    [
        'its heart',
        'wishlist',
        () => removeWish(oldAlbum, { type: 'release', releaseId: moving }),
    ],
] as const)
    test(`an Edition kept for a ${list} entry is not shown after the entry is removed with ${how}`, async (t) => {
        const catalog = await withCatalog(t);
        await discover(oldAlbum);
        await discover(newAlbum);
        await select(oldAlbum, list, moving);
        catalog.moveTo(newAlbum);
        await discover(newAlbum);
        const kept = (await listEditionSelections(oldAlbum)).editions.find(
            (edition) => edition.movedReleases.length > 0,
        );
        assert.ok(kept);

        const { editions: left } = await removeLast(kept.id);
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
        confirmedCopyIds: await copyIds(oldAlbum),
    });
    assert.ok(
        (await listEditions(oldAlbum)).editions.some(({ id }) => id === made),
    );

    catalog.listed[newAlbum] = [];
    await discover(newAlbum);
    const save = async (
        editionId: string | null,
        openedWith?: Awaited<ReturnType<typeof madeFrom>>,
    ) =>
        saveEditionSelections(newAlbum, {
            list: 'library',
            madeFrom: openedWith ?? (await madeFrom(newAlbum)),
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
            confirmedCopyIds: [],
        });
    const removeAll = async () =>
        removeScopedCollection(newAlbum, {
            list: 'library',
            confirmedCopyIds: await copyIds(newAlbum),
        });
    const [unknown] = (await save(null)).editions;
    assert.ok(unknown);
    assert.deepEqual((await removeAll()).editions, []);
    assert.equal((await save(null)).editions[0]?.id, unknown.id);
    // A dialog that still shows the Edition is outdated once it is hidden.
    await removeAll();
    await assert.rejects(
        save(unknown.id, {
            editions: [{ id: unknown.id, kind: 'unknown' }],
            entryIds: [],
        }),
        { status: 409 },
    );
    await assert.rejects(save(unknown.id), { status: 409 });
});

test('removing the last entry keeps the Album, a renamed Edition and a moved Release for when it is added again', async (t) => {
    await withCatalog(t);
    await discover(oldAlbum);
    await select(oldAlbum, 'library', moving);
    const standard = await editionIdOf(oldAlbum, moving);
    await renameEdition(oldAlbum, standard, 'My edition');
    await moveRelease(oldAlbum, staying, standard);
    const stored = async () => {
        const { album, editions: shown } = await listEditions(oldAlbum);
        return {
            album,
            editions: shown.map(({ name, releaseIds, movedReleaseIds }) => ({
                name,
                releaseIds: releaseIds.toSorted(),
                movedReleaseIds,
            })),
            copies: (await listEditionSelections(oldAlbum)).editions.map(
                ({ copies }) => copies.map(({ id: _id, ...copy }) => copy),
            ),
        };
    };
    const before = await stored();
    assert.equal(before.album?.title, 'Album');
    assert.deepEqual(before.editions, [
        {
            name: 'My edition',
            releaseIds: [moving, staying],
            movedReleaseIds: [staying],
        },
    ]);
    // An exact Copy has the Formats of its Release.
    assert.deepEqual(before.copies, [[{ releaseId: moving, formats: ['cd'] }]]);

    const left = await removeScopedCollection(oldAlbum, {
        list: 'library',
        confirmedCopyIds: await copyIds(oldAlbum),
    });
    assert.equal(left.hasLibrary || left.hasWishlist, false);
    assert.deepEqual(await stored(), { ...before, copies: [[]] });

    await select(oldAlbum, 'library', moving);
    assert.deepEqual(await stored(), before);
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

async function sql<T>(query: string, params: unknown[] = []): Promise<T[]> {
    const orm = await MikroORM.init(createDatabaseConfig());
    try {
        return await orm.em.getConnection().execute<T[]>(query, params);
    } finally {
        await orm.close();
    }
}

const thirdAlbum = '00000000-0000-4000-8000-000000000003';
const thirdEdition = '00000000-0000-4000-8000-0000000000e3';
const early = '2020-01-01T00:00:00.000Z';
const late = '2021-01-01T00:00:00.000Z';

/** Another Album that listed the moving Release once. */
async function addThirdAlbum() {
    await sql(
        "insert into saved_albums (id, title, artist, credits) values (?, 'Third', 'Artist', '[]')",
        [thirdAlbum],
    );
    await sql(
        "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition')",
        [thirdEdition, thirdAlbum],
    );
}

let nextEntry = 1;
/** Saves a Copy or wish for the moving Release, as before MusicBrainz moved it. */
async function addEntry(
    table: 'copies' | 'wishlist_selections',
    album: string,
    edition: string,
    dateAdded: string | null,
) {
    const id = `entry-${nextEntry++}`;
    await sql(
        table === 'copies'
            ? 'insert into copies (id, album_id, edition_id, release_id, date_added) values (?, ?, ?, ?, ?)'
            : "insert into wishlist_selections (id, album_id, edition_id, release_id, date_added, formats) values (?, ?, ?, ?, ?, '[]')",
        [id, album, edition, moving, dateAdded],
    );
    return id;
}

/** Every Copy and wish that names the moving Release. */
async function storedEntries() {
    const columns =
        'id, album_id as album, edition_id as edition, date_added as dateAdded';
    const stored = (table: string) =>
        sql<{
            id: string;
            album: string;
            edition: string;
            dateAdded: string | null;
        }>(`select ${columns} from ${table} where release_id = ? order by id`, [
            moving,
        ]);
    return {
        copies: await stored('copies'),
        wishes: await stored('wishlist_selections'),
    };
}

async function moveHere(album = newAlbum, body: unknown = undefined) {
    return selectionsRoute.POST(
        new Request('http://localhost', {
            method: 'POST',
            body: JSON.stringify(body ?? { releaseId: moving }),
        }),
        { params: Promise.resolve({ id: album }) },
    );
}

/** Both Albums are discovered, and `save` runs before the Release moves. */
async function withMovedRelease(
    t: TestContext,
    save: (oldEdition: string) => Promise<unknown>,
) {
    const catalog = await withCatalog(t);
    // The Edition keeps another Release when the first one moves.
    catalog.listed[oldAlbum]![1] = release(staying, oldAlbum, [1, 2]);
    await discover(oldAlbum);
    await discover(newAlbum);
    const oldEdition = await editionIdOf(oldAlbum, moving);
    await save(oldEdition);
    catalog.moveTo(newAlbum);
    await discover(newAlbum);
    return {
        catalog,
        oldEdition,
        newEdition: await editionIdOf(newAlbum, moving),
    };
}

for (const list of ['library', 'wishlist'] as const) {
    test(`a Release that a ${list} entry of its old Album names is shown there and in the new Album, and cannot be added again`, async (t) => {
        await withMovedRelease(t, () => select(oldAlbum, list, moving));
        const before = await listEditionSelections(newAlbum);
        const inOldAlbum = [{ id: oldAlbum, title: 'Album' }];
        assert.deepEqual(before.releasesElsewhere, [
            {
                releaseId: moving,
                library: list === 'library' ? inOldAlbum : [],
                wishlist: list === 'wishlist' ? inOldAlbum : [],
            },
        ]);
        const old = await listEditionSelections(oldAlbum);
        assert.deepEqual(old.releasesElsewhere, []);
        assert.deepEqual(
            old.editions.map(({ name, formats, movedReleases }) => [
                name,
                formats,
                movedReleases,
            ]),
            [
                [
                    'Standard edition',
                    ['cd'],
                    [
                        {
                            copies: list === 'library' ? 1 : 0,
                            wishes: list === 'wishlist' ? 1 : 0,
                            album: { id: newAlbum, title: 'Album' },
                        },
                    ],
                ],
            ],
        );

        for (const next of ['library', 'wishlist'] as const) {
            await assert.rejects(select(newAlbum, next, moving), {
                status: 409,
                message: /under Album\. Move it here instead\.$/u,
            });
        }
        await assert.rejects(
            changeReleaseCollection(newAlbum, {
                list: 'library',
                action: 'add',
                releaseId: moving,
            }),
            { status: 409 },
        );
        assert.deepEqual(await listEditionSelections(newAlbum), before);
    });
}

test('moving takes every Copy to the new Album with its date, keeps other entries, and lets an open dialog save', async (t) => {
    const ids: string[] = [];
    const { oldEdition, newEdition } = await withMovedRelease(
        t,
        async (edition) => {
            ids.push(await addEntry('copies', oldAlbum, edition, early));
            ids.push(await addEntry('copies', oldAlbum, edition, null));
            await saveEditionSelections(oldAlbum, {
                list: 'library',
                confirmedCopyIds: [],
                madeFrom: await madeFrom(oldAlbum),
                selections: [
                    {
                        editionId: edition,
                        formats: ['vinyl'],
                        releaseIds: [staying],
                        removeWishReleaseIds: [],
                    },
                ],
                removeReleaseIds: [],
            });
        },
    );
    const openedWith = await madeFrom(newAlbum);
    const response = await moveHere();
    assert.equal(response.status, 200, await response.clone().text());
    const moved = await response.json();
    assert.deepEqual(moved.libraryReleaseIds, [moving]);
    assert.deepEqual(moved.releasesElsewhere, []);
    const stored = await storedEntries();
    assert.deepEqual(stored, {
        copies: [
            {
                id: ids[0],
                album: newAlbum,
                edition: newEdition,
                dateAdded: early,
            },
            {
                id: ids[1],
                album: newAlbum,
                edition: newEdition,
                dateAdded: null,
            },
        ],
        wishes: [],
    });
    const old = await listEditionSelections(oldAlbum);
    assert.deepEqual(old.libraryReleaseIds, [staying]);
    assert.deepEqual(
        old.editions.map((edition) => [
            edition.id,
            edition.libraryFormats,
            edition.movedReleases,
        ]),
        [[oldEdition, ['vinyl'], []]],
    );

    // The dialog that was open takes over only the moved entries.
    await saveEditionSelections(newAlbum, {
        list: 'library',
        madeFrom: {
            ...openedWith,
            entryIds: moved.entries.map(({ id }: { id: string }) => id),
        },
        confirmedCopyIds: [],
        selections: [
            {
                editionId: newEdition,
                formats: ['cd'],
                releaseIds: [],
                removeWishReleaseIds: [],
            },
        ],
        removeReleaseIds: [],
    });
    assert.deepEqual(await storedEntries(), stored);

    // A repeated press changes nothing.
    assert.equal((await moveHere()).status, 200);
    assert.deepEqual(await storedEntries(), stored);
});

test('moving a wish keeps its date, and wishes in several Albums become one', async (t) => {
    let earliest = '';
    const { newEdition } = await withMovedRelease(t, async (edition) => {
        await addThirdAlbum();
        await addEntry('wishlist_selections', oldAlbum, edition, null);
        await addEntry('wishlist_selections', oldAlbum, edition, late);
        earliest = await addEntry(
            'wishlist_selections',
            thirdAlbum,
            thirdEdition,
            early,
        );
    });
    assert.deepEqual(
        (
            await listEditionSelections(newAlbum)
        ).releasesElsewhere[0]?.wishlist.map(({ title }) => title),
        ['Album', 'Third'],
    );
    assert.equal((await moveHere()).status, 200);
    assert.deepEqual(await storedEntries(), {
        copies: [],
        wishes: [
            {
                id: earliest,
                album: newAlbum,
                edition: newEdition,
                dateAdded: early,
            },
        ],
    });
});

test('moving a Copy removes the wish, whichever Album has it, and changes nothing when it fails halfway', async (t) => {
    let copy = '';
    const { newEdition } = await withMovedRelease(t, async (edition) => {
        await addThirdAlbum();
        copy = await addEntry('copies', oldAlbum, edition, late);
        await addEntry('wishlist_selections', oldAlbum, edition, early);
        await addEntry('wishlist_selections', thirdAlbum, thirdEdition, early);
    });
    const before = await storedEntries();
    assert.equal(before.wishes.length, 2);
    await sql(
        "create trigger refuse_removal before delete on wishlist_selections when old.album_id = '" +
            thirdAlbum +
            "' begin select raise(abort, 'stuck'); end",
    );
    t.mock.method(console, 'error', () => undefined);
    const failed = await moveHere();
    assert.equal(failed.status, 500);
    assert.deepEqual(await storedEntries(), before);

    await sql('drop trigger refuse_removal');
    assert.equal((await moveHere()).status, 200);
    assert.deepEqual(await storedEntries(), {
        copies: [
            {
                id: copy,
                album: newAlbum,
                edition: newEdition,
                dateAdded: late,
            },
        ],
        wishes: [],
    });
});

test('a move is refused when the entry was removed or the Release moved on meanwhile', async (t) => {
    const { catalog, oldEdition } = await withMovedRelease(t, () =>
        select(oldAlbum, 'library', moving),
    );
    assert.equal((await moveHere(newAlbum, { releaseId: 'x' })).status, 400);

    // The Release is back in its old Album.
    catalog.moveTo(oldAlbum);
    await discover(oldAlbum);
    const stored = await storedEntries();
    const away = await moveHere();
    assert.equal(away.status, 409);
    assert.match((await away.json()).error, /not in this Album/u);
    assert.deepEqual(await storedEntries(), stored);

    catalog.moveTo(newAlbum);
    await discover(newAlbum);
    await removeScopedCollection(oldAlbum, {
        list: 'library',
        editionId: oldEdition,
        confirmedCopyIds: await copyIds(oldAlbum),
    });
    const gone = await moveHere();
    assert.equal(gone.status, 409);
    assert.match((await gone.json()).error, /no longer in your Library/u);
    assert.deepEqual(await storedEntries(), { copies: [], wishes: [] });
});

test('presses at the same time move the entry once', async (t) => {
    await withMovedRelease(t, () => select(oldAlbum, 'wishlist', moving));
    const responses = await Promise.all([moveHere(), moveHere()]);
    assert.deepEqual(
        responses.map(({ status }) => status),
        [200, 200],
    );
    const { copies, wishes } = await storedEntries();
    assert.deepEqual(copies, []);
    assert.deepEqual(
        wishes.map(({ album }) => album),
        [newAlbum],
    );
});
