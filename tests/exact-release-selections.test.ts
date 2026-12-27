import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { GET, PUT } from '@/app/api/albums/[id]/selections/route';
import { draftEditions } from './support/draft-editions.ts';

const id = '00000000-0000-4000-8000-000000000001';
const multi = '00000000-0000-4000-8000-000000000002';
const unknown = '00000000-0000-4000-8000-000000000003';
const standard = '00000000-0000-4000-8000-0000000000e1';
const otherEdition = '00000000-0000-4000-8000-0000000000e2';
const context = { params: Promise.resolve({ id }) };

test('a Release selected in two Editions is rejected without changing either list', async () => {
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
            "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition'), (?, ?, 'unknown', 'Unknown edition')",
            [standard, id, otherEdition, id],
        );
        await db.execute(
            'insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, ?, ?, ?)',
            [unknown, id, 'Unknown', '[]', standard],
        );
        for (const list of ['library', 'wishlist']) {
            const response = await PUT(
                new Request('http://localhost', {
                    method: 'PUT',
                    body: JSON.stringify({
                        list,
                        draftEditions: await draftEditions(id),
                        selections: [
                            {
                                editionId: standard,
                                formats: null,
                                releaseIds: [unknown],
                            },
                            {
                                editionId: otherEdition,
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
        await db.execute(
            "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition'), (?, ?, 'unknown', 'Unknown edition')",
            [standard, id, otherEdition, id],
        );
        const otherRelease = '00000000-0000-4000-8000-000000000005';
        for (const [releaseId, title, formats, editionId] of [
            [multi, 'CD and vinyl', '["cd","vinyl"]', standard],
            [unknown, 'Unknown', '[]', standard],
            [otherRelease, 'Deluxe', '["cd"]', otherEdition],
        ]) {
            await db.execute(
                'insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, ?, ?, ?)',
                [releaseId, id, title, formats, editionId],
            );
        }
        const save = async (list: string, formats: string[] | null) =>
            PUT(
                new Request('http://localhost', {
                    method: 'PUT',
                    body: JSON.stringify({
                        list,
                        draftEditions: await draftEditions(id),
                        selections: [
                            {
                                editionId: standard,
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
                    draftEditions: await draftEditions(id),
                    selections: [
                        { editionId: standard, formats: null, releaseIds: [] },
                    ],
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
                    draftEditions: await draftEditions(id),
                    selections: [
                        {
                            editionId: standard,
                            formats: null,
                            releaseIds: [multi, otherRelease],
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
                {
                    release_id: unknown,
                    edition_id: standard,
                    format: null,
                },
            ],
        );
        // Owned Releases cannot be wished for; wishes saved before that rule
        // remain, as these do.
        assert.equal((await save('wishlist', null)).status, 409);
        for (const [wishId, releaseId] of [
            ['00000000-0000-4000-8000-000000000007', multi],
            ['00000000-0000-4000-8000-000000000008', unknown],
        ])
            await db.execute(
                "insert into wishlist_selections (id, album_id, edition_id, release_id, formats) values (?, ?, ?, ?, '[]')",
                [wishId, id, standard, releaseId],
            );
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
                    draftEditions: await draftEditions(id),
                    selections: [
                        {
                            editionId: standard,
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
        const remove = async (confirmRemoval: boolean) =>
            PUT(
                new Request('http://localhost', {
                    method: 'PUT',
                    body: JSON.stringify({
                        list: 'library',
                        draftEditions: await draftEditions(id),
                        selections: [{ editionId: standard, formats: ['cd'] }],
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

test('adding a wished Release to the Library removes its wish and keeps the Edition wish', async () => {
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
            "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition')",
            [standard, id],
        );
        for (const releaseId of [multi, unknown])
            await db.execute(
                'insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, ?, ?, ?)',
                [releaseId, id, 'Release', '["cd"]', standard],
            );
        const save = async (list: string, selection: object) =>
            PUT(
                new Request('http://localhost', {
                    method: 'PUT',
                    body: JSON.stringify({
                        list,
                        draftEditions: await draftEditions(id),
                        selections: [{ editionId: standard, ...selection }],
                    }),
                }),
                context,
            );
        const wished = await save('wishlist', {
            formats: ['vinyl'],
            releaseIds: [multi, unknown],
        });
        assert.equal(wished.status, 200, await wished.clone().text());

        const added = await save('library', {
            formats: null,
            releaseIds: [multi],
        });
        assert.equal(added.status, 200, await added.clone().text());

        const result = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.deepEqual(result.libraryReleaseIds, [multi]);
        assert.deepEqual(result.wishlistReleaseIds, [unknown]);
        assert.deepEqual(result.editions[0].wishlistFormats, ['vinyl']);
    } finally {
        await orm.close();
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
});
