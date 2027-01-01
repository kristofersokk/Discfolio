import './support/no-request-spacing.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import * as selectionsRoute from '@/app/api/albums/[id]/selections/route';
import * as wishRoute from '@/app/api/albums/[id]/wish/route';
import { GET as listWishlist } from '@/app/api/wishlist/route';
import { createDatabaseConfig } from '@/db/config';
import { AlbumEntity } from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import { deriveEditions } from '@/library/edition-derivation';
import { copyIds, madeFrom } from './support/made-from.ts';

const id = '00000000-0000-4000-8000-000000000001';
const standard = '00000000-0000-4000-8000-0000000000e1';
const deluxe = '00000000-0000-4000-8000-0000000000e2';
const cd = '00000000-0000-4000-8000-000000000011';
const vinyl = '00000000-0000-4000-8000-000000000012';
const context = { params: Promise.resolve({ id }) };
const album = {
    id,
    title: 'Album',
    artist: 'Artist',
    year: null,
    credits: [],
};
const target = { type: 'album' };
const standardTarget = {
    type: 'edition',
    editionId: standard,
    kind: 'standard',
};
const deluxeTarget = { type: 'edition', editionId: deluxe, kind: 'collector' };
const vinylTarget = { type: 'release', releaseId: vinyl };

type Row = Record<string, unknown>;

/** Runs `work` on a fresh, empty database. */
async function withDatabase(
    work: (database: DatabaseSync, orm: MikroORM) => Promise<void>,
) {
    const directory = mkdtempSync(join(process.cwd(), '.scratch', 'wish-'));
    const previous = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    let database: DatabaseSync | undefined;
    try {
        await orm.migrator.up();
        database = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        database.exec('pragma foreign_keys = on');
        await work(database, orm);
    } finally {
        database?.close();
        await orm.close();
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
}

/** Saves the Album with a Standard and a Deluxe edition and a Release of each. */
function addAlbum(database: DatabaseSync) {
    database.exec(`
        insert into saved_albums (id, title, artist, credits) values ('${id}', 'Album', 'Artist', '[]');
        insert into editions (id, album_id, kind, name) values
            ('${standard}', '${id}', 'standard', 'Standard edition'),
            ('${deluxe}', '${id}', 'collector', 'Deluxe edition');
        insert into catalog_releases (id, album_id, edition_id, title, formats, track_count, tracklist_fingerprint) values
            ('${cd}', '${id}', '${standard}', 'Album', '["cd"]', 1, '["00000000-0000-4000-8000-0000000000f1"]'),
            ('${vinyl}', '${id}', '${standard}', 'Album', '["vinyl"]', 1, '["00000000-0000-4000-8000-0000000000f1"]');
    `);
}

const request = (method: string, body: unknown) =>
    new Request('http://localhost', { method, body: JSON.stringify(body) });

/** Asks the wish route and returns the Album's selections. */
async function change(method: 'PUT' | 'DELETE', body: object) {
    const response = await wishRoute[method](request(method, body), context);
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
}
const wish = (formats: string[]) => change('PUT', { target, formats, album });
const unwish = () => change('DELETE', { target });

async function saveDialog(body: object) {
    const response = await selectionsRoute.PUT(
        request('PUT', {
            madeFrom: await madeFrom(id),
            album,
            ...body,
        }),
        context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
}

const storedWishes = (database: DatabaseSync): Row[] =>
    database
        .prepare(
            'select edition_id, release_id, formats, date_added from wishlist_selections order by edition_id, release_id',
        )
        .all()
        .map((row) => ({ ...row }));
const albumWish = (database: DatabaseSync) =>
    storedWishes(database).find((row) => row.edition_id === null);

test('an Album is wished for before any Edition or Release is known, which creates none', () =>
    withDatabase(async (database) => {
        const selections = await wish(['cd', 'vinyl']);
        assert.deepEqual(selections.albumWishFormats, ['vinyl', 'cd']);
        assert.equal(selections.hasWishlist, true);
        assert.deepEqual(selections.editions, []);
        const stored = albumWish(database);
        assert.ok(stored);
        assert.equal(stored.release_id, null);
        assert.deepEqual(JSON.parse(String(stored.formats)), ['vinyl', 'cd']);
        assert.ok(Date.parse(String(stored.date_added)));
        assert.equal(
            database.prepare('select count(*) as count from editions').get()
                ?.count,
            0,
        );
    }));

test('wishing for an Album again changes the Formats and keeps the date', () =>
    withDatabase(async (database) => {
        await wish(['cd']);
        const added = '2026-01-01T00:00:00.000Z';
        database.exec(`update wishlist_selections set date_added = '${added}'`);
        const selections = await wish([]);
        assert.deepEqual(selections.albumWishFormats, []);
        assert.deepEqual(storedWishes(database), [
            {
                edition_id: null,
                release_id: null,
                formats: '[]',
                date_added: added,
            },
        ]);
    }));

test('the database refuses a second Album wish, and a wish for a Release without an Edition', () =>
    withDatabase(async (database) => {
        addAlbum(database);
        const insert = (
            wishId: string,
            edition: string | null,
            release: string | null,
        ) =>
            database
                .prepare(
                    "insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, '[]')",
                )
                .run(wishId, id, edition, release);
        insert('album', null, null);
        assert.throws(() => insert('second', null, null), /UNIQUE/u);
        assert.throws(() => insert('release', null, cd), /CHECK/u);
        // Wishes for the Album's Editions and Releases are not affected.
        insert('edition', standard, null);
        insert('exact', standard, cd);
        assert.equal(storedWishes(database).length, 3);
    }));

test('removing the Album wish keeps the other wishes, and removing it again is harmless', () =>
    withDatabase(async (database) => {
        addAlbum(database);
        await change('PUT', { target: standardTarget, formats: ['cd'] });
        await change('PUT', { target: vinylTarget });
        const others = storedWishes(database);
        await wish([]);
        assert.equal(storedWishes(database).length, 3);
        const selections = await unwish();
        assert.equal(selections.albumWishFormats, null);
        assert.equal(selections.hasWishlist, true);
        assert.deepEqual(storedWishes(database), others);
        await unwish();
        assert.deepEqual(storedWishes(database), others);
    }));

test('changing and removing the other entries leaves the Album wish as it is', () =>
    withDatabase(async (database) => {
        addAlbum(database);
        await wish(['cd']);
        const stored = albumWish(database);
        const unchanged = (step: string) =>
            assert.deepEqual(albumWish(database), stored, step);

        await change('PUT', { target: standardTarget, formats: [] });
        await change('PUT', { target: vinylTarget });
        await change('PUT', { target: deluxeTarget, formats: ['digital'] });
        unchanged('wishes for Editions and a Release');
        await saveDialog({
            list: 'library',
            selections: [
                { editionId: standard, formats: ['cd'], removeWish: true },
            ],
        });
        unchanged('a Copy that removes the wish for its Edition');
        await change('DELETE', { target: vinylTarget });
        await change('DELETE', { target: deluxeTarget });
        unchanged('no other wishes left');
        assert.equal(storedWishes(database).length, 1);
        const removed = await selectionsRoute.DELETE(
            request('DELETE', {
                list: 'library',
                confirmedCopyIds: await copyIds(id),
            }),
            context,
        );
        assert.equal(removed.status, 200);
        unchanged("the Album's Copies removed");
    }));

test('deriving the Editions again leaves the Album wish as it is and uses no Edition for it', () =>
    withDatabase(async (database, orm) => {
        addAlbum(database);
        await change('PUT', { target: standardTarget, formats: ['cd'] });
        await wish(['vinyl']);
        const stored = albumWish(database);
        const derive = () =>
            queueWrite(orm, async (em) =>
                deriveEditions(em, await em.findOneOrFail(AlbumEntity, { id })),
            );
        await derive();
        assert.deepEqual(albumWish(database), stored);
        // The wish for the Standard edition was not joined with it.
        assert.equal(storedWishes(database).length, 2);

        // Without Releases or other entries, no derived Edition is in use.
        database.exec(
            'delete from wishlist_selections where edition_id is not null; delete from catalog_releases',
        );
        await derive();
        assert.deepEqual(albumWish(database), stored);
        assert.deepEqual(
            database
                .prepare('select id from editions')
                .all()
                .map((row) => row.id),
            [deluxe],
        );
    }));

test('the Wishlist lists the Album wish beside the wishes for its Editions', () =>
    withDatabase(async (database) => {
        addAlbum(database);
        await change('PUT', { target: standardTarget, formats: ['cd'] });
        await wish(['vinyl']);
        const entries: Row[] = await (await listWishlist()).json();
        assert.deepEqual(
            entries
                .map(({ id: albumId, anyEdition, editionName, formats }) => ({
                    albumId,
                    anyEdition,
                    editionName,
                    formats,
                }))
                .toSorted((a, b) =>
                    String(a.formats).localeCompare(String(b.formats)),
                ),
            [
                {
                    albumId: id,
                    anyEdition: undefined,
                    editionName: undefined,
                    formats: ['cd'],
                },
                {
                    albumId: id,
                    anyEdition: true,
                    editionName: undefined,
                    formats: ['vinyl'],
                },
            ],
        );
    }));

test("an Edition's wish is saved, changed and removed without touching the others", () =>
    withDatabase(async (database) => {
        addAlbum(database);
        await wish(['vinyl']);
        await change('PUT', { target: deluxeTarget, formats: ['cd'] });
        await change('PUT', { target: vinylTarget });
        const others = storedWishes(database);

        await change('PUT', {
            target: standardTarget,
            formats: ['cassette', 'cd'],
        });
        const stored = () =>
            storedWishes(database).filter(
                ({ edition_id, release_id }) =>
                    edition_id === standard && release_id === null,
            );
        const added = '2026-01-01T00:00:00.000Z';
        assert.deepEqual(
            stored().map(({ formats }) => formats),
            ['["cd","cassette"]'],
        );
        database.exec(
            `update wishlist_selections set date_added = '${added}' where edition_id = '${standard}' and release_id is null`,
        );
        await change('PUT', { target: standardTarget, formats: [] });
        assert.deepEqual(
            stored().map(({ formats, date_added }) => [formats, date_added]),
            [['[]', added]],
        );

        const { editions } = await change('DELETE', { target: standardTarget });
        assert.deepEqual(storedWishes(database), others);
        assert.deepEqual(
            editions.map(
                ({ id: editionId, wishlistFormats, wishlistCount }: Row) => [
                    editionId,
                    wishlistFormats,
                    wishlistCount,
                ],
            ),
            [
                [standard, null, 1],
                [deluxe, ['cd'], 1],
            ],
        );
        // Removing it again is harmless.
        await change('DELETE', { target: standardTarget });
        assert.deepEqual(storedWishes(database), others);
    }));

test('a wish for an Edition that is gone, hidden or of another kind is refused with 409', () =>
    withDatabase(async (database) => {
        addAlbum(database);
        await change('PUT', { target: standardTarget, formats: ['cd'] });
        const hidden = '00000000-0000-4000-8000-0000000000e3';
        database.exec(
            `insert into editions (id, album_id, kind, name) values ('${hidden}', '${id}', 'named', 'Hidden edition')`,
        );
        const before = storedWishes(database);
        for (const outdated of [
            { ...standardTarget, editionId: cd },
            { ...standardTarget, editionId: hidden, kind: 'named' },
            // Discovery made it another Edition since the page loaded.
            { ...standardTarget, kind: 'unknown' },
            // The Album had no Editions when the page loaded.
            { type: 'edition', editionId: null, kind: 'unknown' },
        ])
            for (const method of ['PUT', 'DELETE'] as const) {
                const response = await wishRoute[method](
                    request(method, {
                        target: outdated,
                        ...(method === 'PUT' ? { formats: [] } : {}),
                    }),
                    context,
                );
                assert.equal(response.status, 409, JSON.stringify(outdated));
                assert.equal((await response.json()).code, 'editions-changed');
                assert.deepEqual(storedWishes(database), before);
            }
    }));

test('the first wish for an Edition of an Album without any creates its Unknown edition', () =>
    withDatabase(async () => {
        const { editions } = await change('PUT', {
            target: { type: 'edition', editionId: null, kind: 'unknown' },
            formats: ['digital'],
            album,
        });
        assert.deepEqual(
            editions.map(({ kind, wishlistFormats }: Row) => [
                kind,
                wishlistFormats,
            ]),
            [['unknown', ['digital']]],
        );
    }));

test('invalid wish requests are refused and store nothing', () =>
    withDatabase(async (database) => {
        for (const [method, body, status] of [
            ['PUT', { target, formats: ['cd', 'cd'], album }, 400],
            ['PUT', { target, formats: ['streaming'], album }, 400],
            ['PUT', { formats: [], album }, 400],
            ['PUT', { target, formats: [], album: { ...album, id: cd } }, 400],
            // The Album is not saved and its details are missing.
            ['PUT', { target, formats: [] }, 409],
            ['DELETE', {}, 400],
            ['DELETE', { target: { type: 'edition' } }, 400],
            ['PUT', { target: standardTarget, album }, 400],
            // A Release has its own Formats.
            ['PUT', { target: vinylTarget, formats: ['cd'], album }, 400],
        ] as const) {
            const response = await wishRoute[method](
                request(method, body),
                context,
            );
            assert.equal(response.status, status, JSON.stringify(body));
            assert.equal(typeof (await response.json()).error, 'string');
        }
        assert.deepEqual(storedWishes(database), []);
    }));
