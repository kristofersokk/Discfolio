import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import * as route from '@/app/api/albums/[id]/selections/route';
import { copyIds, madeFrom } from './support/made-from.ts';
import { unwishEdition, wishForEdition } from './support/wishes.ts';

test('removing an Edition from Library preserves other Editions and the Wishlist', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.scratch', 'scoped-'));
    const previous = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    const id = '00000000-0000-4000-8000-000000000001';
    const context = { params: Promise.resolve({ id }) };
    const request = (method: string, body: unknown) =>
        new Request('http://localhost', { method, body: JSON.stringify(body) });
    try {
        await orm.migrator.up();
        const db = orm.em.getConnection();
        await db.execute(
            'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
            [id, 'Album', 'Artist', '[]'],
        );
        const standard = '00000000-0000-4000-8000-0000000000e1';
        const unknown = '00000000-0000-4000-8000-0000000000e2';
        await db.execute(
            "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition'), (?, ?, 'unknown', 'Unknown edition')",
            [standard, id, unknown, id],
        );
        // A derived Edition is shown only while something uses it.
        await db.execute(
            "insert into catalog_releases (id, album_id, edition_id, title, formats) values ('00000000-0000-4000-8000-0000000000a1', ?, ?, 'Standard Release', '[]'), ('00000000-0000-4000-8000-0000000000a2', ?, ?, 'Unknown Release', '[]')",
            [id, standard, id, unknown],
        );
        assert.equal(
            (
                await route.PUT(
                    request('PUT', {
                        list: 'library',
                        madeFrom: await madeFrom(id),
                        selections: [
                            { editionId: standard, formats: ['cd'] },
                            { editionId: unknown, formats: ['vinyl'] },
                        ],
                    }),
                    context,
                )
            ).status,
            200,
        );
        for (const [editionId, format] of [
            [standard, 'cd'],
            [unknown, 'vinyl'],
        ] as const)
            assert.equal(
                (await wishForEdition(id, editionId, [format])).status,
                200,
            );
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', {
                        list: 'library',
                        editon: standard,
                        confirmedCopyIds: await copyIds(id),
                    }),
                    context,
                )
            ).status,
            400,
        );
        type Row = { id: string; libraryFormats: string[] | null };
        const before = await (
            await route.GET(new Request('http://localhost'), context)
        ).json();
        assert.equal(
            before.editions.find((e: Row) => e.id === standard).libraryCount,
            1,
        );
        assert.equal(
            before.editions.find((e: Row) => e.id === unknown).wishlistCount,
            1,
        );
        const result = await route.DELETE(
            request('DELETE', {
                list: 'library',
                editionId: standard,
                confirmedCopyIds: await copyIds(id, standard),
            }),
            context,
        );
        assert.equal(result.status, 200);
        const data = await result.json();
        assert.equal(
            data.editions.find((e: Row) => e.id === standard).libraryFormats,
            null,
        );
        assert.deepEqual(
            data.editions.find((e: Row) => e.id === unknown).libraryFormats,
            ['vinyl'],
        );
        assert.equal(data.hasWishlist, true);
        const release = '00000000-0000-4000-8000-000000000002';
        await db.execute(
            'insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, ?, ?, ?)',
            [release, id, 'Standard Release', '["cd"]', standard],
        );
        for (const copy of [
            '00000000-0000-4000-8000-000000000003',
            '00000000-0000-4000-8000-000000000004',
        ]) {
            await db.execute(
                'insert into copies (id, album_id, edition_id, release_id) values (?, ?, ?, ?)',
                [copy, id, standard, release],
            );
        }
        const unknownRelease = '00000000-0000-4000-8000-000000000005';
        await db.execute(
            'insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, ?, ?, ?)',
            [unknownRelease, id, 'Unknown Release', '[]', unknown],
        );
        await db.execute(
            'insert into copies (id, album_id, edition_id, release_id) values (?, ?, ?, ?)',
            [
                '00000000-0000-4000-8000-000000000006',
                id,
                unknown,
                unknownRelease,
            ],
        );
        const exact = await (
            await route.GET(new Request('http://localhost'), context)
        ).json();
        assert.equal(
            exact.editions.find((e: Row) => e.id === standard).libraryCount,
            2,
        );
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', { list: 'library', editionId: standard }),
                    context,
                )
            ).status,
            409,
        );
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', {
                        list: 'library',
                        editionId: standard,
                        confirmedCopyIds: await copyIds(id, standard),
                    }),
                    context,
                )
            ).status,
            200,
        );
        const afterExactRemoval = await (
            await route.GET(new Request('http://localhost'), context)
        ).json();
        assert.deepEqual(afterExactRemoval.libraryReleaseIds, [unknownRelease]);
        // Wishes are removed one at a time, by their hearts.
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', {
                        list: 'wishlist',
                        confirmedCopyIds: await copyIds(id),
                    }),
                    context,
                )
            ).status,
            400,
        );
        for (const editionId of [standard, unknown])
            assert.equal((await unwishEdition(id, editionId)).status, 200);
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', { list: 'library', editionId: unknown }),
                    context,
                )
            ).status,
            409,
        );
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', { list: 'library' }),
                    context,
                )
            ).status,
            409,
        );
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', {
                        list: 'library',
                        confirmedCopyIds: await copyIds(id),
                    }),
                    context,
                )
            ).status,
            200,
        );
        assert.equal(
            (await route.GET(new Request('http://localhost'), context)).status,
            200,
        );
        assert.equal(
            (
                await db.execute(
                    'select id from catalog_releases where id = ?',
                    [release],
                )
            ).length,
            1,
        );
    } finally {
        await orm.close();
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
});
