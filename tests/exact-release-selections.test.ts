import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../src/db/config.ts';
import { GET, PUT } from '../src/app/api/albums/[id]/selections/route.ts';

const id = '00000000-0000-4000-8000-000000000001';
const multi = '00000000-0000-4000-8000-000000000002';
const unknown = '00000000-0000-4000-8000-000000000003';
const context = { params: Promise.resolve({ id }) };

test('duplicate Unclassified Release selections are rejected without changing either list', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.scratch', 'exact-'));
    const previous = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    try {
        await orm.migrator.up();
        const db = orm.em.getConnection();
        await db.execute(
            'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
            [id, 'Album', 'Artist', '[]'],
        );
        await db.execute(
            'insert into catalog_releases (id, album_id, title, formats, standard) values (?, ?, ?, ?, ?)',
            [unknown, id, 'Unknown', '[]', 0],
        );
        for (const list of ['library', 'wishlist']) {
            const response = await PUT(
                new Request('http://localhost', {
                    method: 'PUT',
                    body: JSON.stringify({
                        list,
                        selections: [
                            {
                                name: null,
                                formats: null,
                                releaseIds: [unknown],
                            },
                            {
                                name: 'Deluxe',
                                formats: null,
                                releaseIds: [unknown],
                            },
                        ],
                    }),
                }),
                context,
            );
            assert.equal(response.status, 400, await response.clone().text());
        }
        const result = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.deepEqual(result.libraryReleaseCopyCounts, []);
        assert.deepEqual(result.wishlistReleaseIds, []);
    } finally {
        await orm.close();
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
});

test('exact Releases can be saved without an implicit unspecified selection', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.scratch', 'exact-'));
    const previous = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    try {
        await orm.migrator.up();
        const db = orm.em.getConnection();
        await db.execute(
            'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
            [id, 'Album', 'Artist', '[]'],
        );
        for (const [releaseId, title, formats, standard] of [
            [multi, 'CD and vinyl', '["cd","vinyl"]', 1],
            [unknown, 'Unknown', '[]', 0],
        ]) {
            await db.execute(
                'insert into catalog_releases (id, album_id, title, formats, standard) values (?, ?, ?, ?, ?)',
                [releaseId, id, title, formats, standard],
            );
        }
        const namedId = '00000000-0000-4000-8000-000000000004';
        const namedRelease = '00000000-0000-4000-8000-000000000005';
        await db.execute(
            'insert into named_editions (id, album_id, name, normalized_name) values (?, ?, ?, ?)',
            [namedId, id, 'Deluxe', 'deluxe'],
        );
        await db.execute(
            'insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, ?, ?, ?)',
            [namedRelease, id, 'Deluxe', '["cd"]', namedId],
        );
        const save = (list: string, formats: string[] | null) =>
            PUT(
                new Request('http://localhost', {
                    method: 'PUT',
                    body: JSON.stringify({
                        list,
                        selections: [
                            {
                                name: null,
                                formats,
                                releaseIds: [multi, unknown],
                            },
                        ],
                    }),
                }),
                context,
            );
        const emptySelection = await PUT(
            new Request('http://localhost', {
                method: 'PUT',
                body: JSON.stringify({
                    list: 'library',
                    selections: [{ name: null, formats: null, releaseIds: [] }],
                }),
            }),
            context,
        );
        assert.equal(emptySelection.status, 400);
        const wrongEdition = await PUT(
            new Request('http://localhost', {
                method: 'PUT',
                body: JSON.stringify({
                    list: 'library',
                    selections: [
                        {
                            name: null,
                            formats: null,
                            releaseIds: [multi, namedRelease],
                        },
                    ],
                }),
            }),
            context,
        );
        assert.equal(wrongEdition.status, 400);
        assert.equal(
            (await db.execute('select count(*) as count from copies'))[0]
                ?.count,
            0,
        );
        assert.equal((await save('library', null)).status, 200);
        const selected = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.equal(selected.editions[0].libraryFormats, null);
        assert.deepEqual(selected.libraryReleaseIds.sort(), [multi, unknown]);
        assert.deepEqual(
            await db.execute(
                'select release_id, edition_id, format from copies order by release_id',
            ),
            [
                {
                    release_id: multi,
                    edition_id: selected.editions[0].id,
                    format: null,
                },
                { release_id: unknown, edition_id: null, format: null },
            ],
        );
        assert.equal((await save('wishlist', null)).status, 200);
        assert.equal((await save('library', ['cd'])).status, 200);
        const both = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.deepEqual(both.editions[0].libraryFormats, ['cd']);
        assert.deepEqual(both.wishlistReleaseIds.sort(), [multi, unknown]);
        assert.equal(
            (await db.execute('select count(*) as count from copies'))[0]
                ?.count,
            3,
        );
        await db.execute(
            'insert into copies (id, album_id, edition_id, release_id) values (?, ?, ?, ?)',
            [
                '00000000-0000-4000-8000-000000000006',
                id,
                selected.editions[0].id,
                multi,
            ],
        );
        const multiple = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.deepEqual(
            multiple.libraryReleaseCopyCounts.find(
                (item: { releaseId: string }) => item.releaseId === multi,
            ),
            { releaseId: multi, count: 2 },
        );
        const removeWish = await PUT(
            new Request('http://localhost', {
                method: 'PUT',
                body: JSON.stringify({
                    list: 'library',
                    selections: [
                        {
                            name: null,
                            formats: ['cd'],
                            releaseIds: [multi],
                            removeWishReleaseIds: [multi],
                        },
                    ],
                }),
            }),
            context,
        );
        assert.equal(removeWish.status, 200);
        const afterWishRemoval = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.deepEqual(afterWishRemoval.wishlistReleaseIds, [unknown]);
        assert.equal(
            afterWishRemoval.libraryReleaseCopyCounts.find(
                (item: { releaseId: string }) => item.releaseId === multi,
            ).count,
            2,
        );
        const remove = (confirmRemoval: boolean) =>
            PUT(
                new Request('http://localhost', {
                    method: 'PUT',
                    body: JSON.stringify({
                        list: 'library',
                        selections: [{ name: null, formats: ['cd'] }],
                        removeReleaseIds: [multi],
                        confirmRemoval,
                    }),
                }),
                context,
            );
        assert.equal((await remove(false)).status, 409);
        assert.equal((await remove(true)).status, 200);
        const afterRemoval = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.deepEqual(afterRemoval.libraryReleaseIds, [unknown]);
        assert.deepEqual(afterRemoval.wishlistReleaseIds, [unknown]);
    } finally {
        await orm.close();
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
});
