import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../src/db/config.ts';
import * as route from '../src/app/api/albums/[id]/selections/route.ts';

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
        await orm.em
            .getConnection()
            .execute(
                'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                [id, 'Album', 'Artist', '[]'],
            );
        for (const list of ['library', 'wishlist']) {
            assert.equal(
                (
                    await route.PUT(
                        request('PUT', {
                            list,
                            selections: [
                                { name: null, formats: ['cd'] },
                                { name: 'Deluxe', formats: ['vinyl'] },
                            ],
                        }),
                        context,
                    )
                ).status,
                200,
            );
        }
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', {
                        list: 'library',
                        editon: null,
                        confirmRemoval: true,
                    }),
                    context,
                )
            ).status,
            400,
        );
        await orm.em
            .getConnection()
            .execute(
                'insert into named_editions (id, album_id, name, normalized_name, wishlist_formats) values (?, ?, ?, ?, ?)',
                [
                    '00000000-0000-4000-8000-000000000007',
                    id,
                    'DELUXE',
                    'deluxe',
                    '[]',
                ],
            );
        const before = await (
            await route.GET(new Request('http://localhost'), context)
        ).json();
        assert.equal(
            before.editions.find(
                (e: { name: string | null }) => e.name === null,
            ).libraryCount,
            1,
        );
        assert.equal(
            before.editions.find(
                (e: { name: string | null }) => e.name === 'Deluxe',
            ).wishlistCount,
            2,
        );
        const result = await route.DELETE(
            request('DELETE', {
                list: 'library',
                edition: null,
                confirmRemoval: true,
            }),
            context,
        );
        assert.equal(result.status, 200);
        const data = await result.json();
        assert.equal(
            data.editions.find((e: { name: string | null }) => e.name === null)
                .libraryFormats,
            null,
        );
        assert.deepEqual(
            data.editions.find(
                (e: { name: string | null }) => e.name === 'Deluxe',
            ).libraryFormats,
            ['vinyl'],
        );
        assert.equal(data.hasWishlist, true);
        const standard = data.editions.find(
            (e: { name: string | null }) => e.name === null,
        );
        const release = '00000000-0000-4000-8000-000000000002';
        const db = orm.em.getConnection();
        await db.execute(
            'insert into catalog_releases (id, album_id, title, formats, standard) values (?, ?, ?, ?, ?)',
            [release, id, 'Standard Release', '["cd"]', 1],
        );
        for (const copy of [
            '00000000-0000-4000-8000-000000000003',
            '00000000-0000-4000-8000-000000000004',
        ]) {
            await db.execute(
                'insert into copies (id, album_id, edition_id, release_id) values (?, ?, ?, ?)',
                [copy, id, standard.id, release],
            );
        }
        const unclassified = '00000000-0000-4000-8000-000000000005';
        await db.execute(
            'insert into catalog_releases (id, album_id, title, formats) values (?, ?, ?, ?)',
            [unclassified, id, 'Unclassified Release', '[]'],
        );
        await db.execute(
            'insert into copies (id, album_id, release_id) values (?, ?, ?)',
            ['00000000-0000-4000-8000-000000000006', id, unclassified],
        );
        const exact = await (
            await route.GET(new Request('http://localhost'), context)
        ).json();
        assert.equal(
            exact.editions.find((e: { name: string | null }) => e.name === null)
                .libraryCount,
            2,
        );
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', { list: 'library', edition: null }),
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
                        edition: null,
                        confirmRemoval: true,
                    }),
                    context,
                )
            ).status,
            200,
        );
        const afterExactRemoval = await (
            await route.GET(new Request('http://localhost'), context)
        ).json();
        assert.deepEqual(afterExactRemoval.libraryReleaseIds, [unclassified]);
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', { list: 'wishlist' }),
                    context,
                )
            ).status,
            409,
        );
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', {
                        list: 'wishlist',
                        confirmRemoval: true,
                    }),
                    context,
                )
            ).status,
            200,
        );
        assert.equal(
            (
                await route.DELETE(
                    request('DELETE', { list: 'library', edition: 'Deluxe' }),
                    context,
                )
            ).status,
            200,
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
                        confirmRemoval: true,
                    }),
                    context,
                )
            ).status,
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
