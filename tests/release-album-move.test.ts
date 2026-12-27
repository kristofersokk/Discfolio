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
} from '@/library/editions';
import { refreshSavedAlbum } from '@/library/refresh';
import {
    discoverReleasePage,
    releasesAreFresh,
} from '@/library/release-discovery';
import {
    listEditionSelections,
    saveEditionSelections,
} from '@/library/selections';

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
        assert.equal(await releasesAreFresh(oldAlbum), true);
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
