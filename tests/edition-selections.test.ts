import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../src/db/config.ts';
import { GET, PUT } from '../src/app/api/albums/[id]/selections/route.ts';
import { GET as getLibrary } from '../src/app/api/library/route.ts';
import { GET as getWishlist } from '../src/app/api/wishlist/route.ts';
import {
    GET as getSavedAlbum,
    PUT as updateLegacyLibrary,
} from '../src/app/api/library/[id]/route.ts';
import { GET as getWishedAlbum } from '../src/app/api/wishlist/[id]/route.ts';
import { savedAlbumSchema } from '../src/library/schemas.ts';

const id = '00000000-0000-4000-8000-000000000001';
const context = { params: Promise.resolve({ id }) };

function save(body: unknown) {
    return PUT(
        new Request(`http://localhost/api/albums/${id}/selections`, {
            method: 'PUT',
            body: JSON.stringify(body),
        }),
        context,
    );
}

test('Edition selections require explicit valid Library formats and persist independent wishes', async () => {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'selections-'),
    );
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    try {
        await orm.migrator.up();
        await orm.em
            .getConnection()
            .execute(
                'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                [id, 'Album', 'Artist', '[]'],
            );
        const empty = await GET(new Request('http://localhost'), context);
        assert.deepEqual((await empty.json()).editions, []);
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [{ name: null, formats: [] }],
                })
            ).status,
            400,
        );
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [{ name: null, formats: ['cd', 'vinyl'] }],
                })
            ).status,
            200,
        );
        const result = await GET(new Request('http://localhost'), context);
        const data = await result.json();
        assert.deepEqual(data.editions[0].libraryFormats.sort(), [
            'cd',
            'vinyl',
        ]);
        assert.equal(data.editions[0].wishlistFormats, null);
        await orm.em
            .getConnection()
            .execute(
                'insert into copies (id, album_id, edition_id, format) values (?, ?, ?, ?)',
                [
                    '00000000-0000-4000-8000-000000000009',
                    id,
                    data.editions[0].id,
                    'cd',
                ],
            );
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [{ name: null, formats: ['cd', 'vinyl'] }],
                })
            ).status,
            200,
        );
        assert.deepEqual(
            await orm.em
                .getConnection()
                .execute(
                    'select count(*) as count from copies where format = ?',
                    ['cd'],
                ),
            [{ count: 2 }],
        );
        assert.equal(
            (
                await save({
                    list: 'wishlist',
                    selections: [{ name: null, formats: [] }],
                })
            ).status,
            200,
        );
        const wishes = await GET(new Request('http://localhost'), context);
        const wished = await wishes.json();
        assert.deepEqual(wished.editions[0].wishlistFormats, []);
        assert.deepEqual(wished.editions[0].libraryFormats.sort(), [
            'cd',
            'vinyl',
        ]);
        assert.deepEqual(
            (
                await (
                    await getSavedAlbum(
                        new Request('http://localhost'),
                        context,
                    )
                ).json()
            ).formats.sort(),
            ['cd', 'vinyl'],
        );
        assert.deepEqual(
            (
                await (
                    await getWishedAlbum(
                        new Request('http://localhost'),
                        context,
                    )
                ).json()
            ).formats,
            [],
        );
        const library = await getLibrary();
        assert.deepEqual(
            (await library.json()).map((entry: { formats: string[] }) =>
                entry.formats.sort(),
            ),
            [['cd', 'vinyl']],
        );
        const wishlist = await getWishlist();
        assert.deepEqual(
            (await wishlist.json()).map(
                (entry: { formats: string[] }) => entry.formats,
            ),
            [[]],
        );
        assert.deepEqual(
            await orm.em
                .getConnection()
                .execute('select format from copies order by format'),
            [{ format: 'cd' }, { format: 'cd' }, { format: 'vinyl' }],
        );
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [
                        { name: 'Super Deluxe', formats: ['digital'] },
                        { name: null, formats: ['cd', 'vinyl'] },
                        { name: 'Anniversary', formats: ['cassette'] },
                    ],
                })
            ).status,
            200,
        );
        const sorted = await GET(new Request('http://localhost'), context);
        assert.deepEqual(
            (await sorted.json()).editions.map(
                (edition: { name: string | null }) => edition.name,
            ),
            [null, 'Anniversary', 'Super Deluxe'],
        );
        const remaining = [
            { name: 'Super Deluxe', formats: ['digital'] },
            { name: 'Anniversary', formats: ['cassette'] },
        ];
        const unconfirmed = await save({
            list: 'library',
            selections: remaining,
        });
        assert.equal(unconfirmed.status, 409);
        assert.match((await unconfirmed.json()).error, /confirm/i);
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: remaining,
                    confirmRemoval: true,
                })
            ).status,
            200,
        );
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [
                        { name: 'Same', formats: ['cd'] },
                        { name: 'same', formats: ['vinyl'] },
                    ],
                })
            ).status,
            400,
        );
        assert.equal(
            (
                await save({
                    list: 'wishlist',
                    selections: [
                        {
                            name: 'Anniversary',
                            formats: ['cassette', 'cassette'],
                        },
                    ],
                })
            ).status,
            400,
        );
        await orm.em
            .getConnection()
            .execute(
                'insert into standard_editions (album_id, formats) values (?, ?)',
                [id, '["cd"]'],
            );
        const withLegacy = await GET(new Request('http://localhost'), context);
        assert.deepEqual(
            (await withLegacy.json()).editions.find(
                (edition: { name: string | null }) => edition.name === null,
            ).libraryFormats,
            ['cd'],
        );
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [...remaining, { name: null, formats: ['cd'] }],
                })
            ).status,
            200,
        );
        assert.deepEqual(
            await orm.em
                .getConnection()
                .execute('select count(*) as count from standard_editions'),
            [{ count: 0 }],
        );
        const afterImport = await GET(new Request('http://localhost'), context);
        assert.deepEqual(
            (await afterImport.json()).editions.find(
                (edition: { name: string | null }) => edition.name === null,
            ).libraryFormats,
            ['cd'],
        );
        await orm.em
            .getConnection()
            .execute(
                'insert into standard_editions (album_id, formats) values (?, ?)',
                [id, '["cd"]'],
            );
        const removal = await updateLegacyLibrary(
            new Request(`http://localhost/api/library/${id}`, {
                method: 'PUT',
                body: JSON.stringify({
                    mode: 'replace',
                    formats: [],
                    confirmRemoval: true,
                }),
            }),
            context,
        );
        assert.equal(removal.status, 200);
        const afterLegacyRemoval = await GET(
            new Request('http://localhost'),
            context,
        );
        assert.ok(
            (await afterLegacyRemoval.json()).editions.some(
                (edition: { libraryFormats: string[] | null }) =>
                    edition.libraryFormats !== null,
            ),
        );
        await orm.em
            .getConnection()
            .execute(
                'insert into wishlist_entries (album_id, formats) values (?, ?)',
                [id, '["cd"]'],
            );
        assert.equal(
            (
                await save({
                    list: 'wishlist',
                    selections: [{ name: null, formats: [] }],
                })
            ).status,
            200,
        );
        assert.deepEqual(
            await orm.em
                .getConnection()
                .execute('select count(*) as count from wishlist_entries'),
            [{ count: 0 }],
        );
        assert.deepEqual(
            await orm.em
                .getConnection()
                .execute('select count(*) as count from wishlist_selections'),
            [{ count: 2 }],
        );
        assert.equal(
            (
                await save({
                    list: 'wishlist',
                    selections: [
                        { name: null, formats: [] },
                        { name: 'Anniversary', formats: ['cd'] },
                    ],
                })
            ).status,
            200,
        );
        await orm.em
            .getConnection()
            .execute(
                "create trigger reject_wish_removal before delete on wishlist_selections begin select raise(abort, 'storage failure'); end",
            );
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [
                        {
                            name: null,
                            formats: ['cd', 'digital'],
                            removeWish: true,
                        },
                        ...remaining,
                    ],
                })
            ).status,
            500,
        );
        const rolledBack = await GET(new Request('http://localhost'), context);
        const unchanged = (await rolledBack.json()).editions.find(
            (edition: { name: string | null }) => edition.name === null,
        );
        assert.deepEqual(unchanged.libraryFormats, ['cd']);
        assert.deepEqual(unchanged.wishlistFormats, []);
        await orm.em
            .getConnection()
            .execute('drop trigger reject_wish_removal');
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [
                        { name: null, formats: ['cd'], removeWish: true },
                        ...remaining,
                    ],
                })
            ).status,
            200,
        );
        const afterWishRemoval = await GET(
            new Request('http://localhost'),
            context,
        );
        const independent = (await afterWishRemoval.json()).editions;
        assert.equal(
            independent.find(
                (edition: { name: string | null }) => edition.name === null,
            ).wishlistFormats,
            null,
        );
        assert.deepEqual(
            independent.find(
                (edition: { name: string | null }) =>
                    edition.name === 'Anniversary',
            ).wishlistFormats,
            ['cd'],
        );
        const releaseId = '00000000-0000-4000-8000-000000000010';
        await orm.em
            .getConnection()
            .execute(
                'insert into catalog_releases (id, album_id, title, formats) values (?, ?, ?, ?)',
                [releaseId, id, 'Unknown format', '[]'],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into copies (id, album_id, release_id, format) values (?, ?, ?, ?)',
                ['00000000-0000-4000-8000-000000000011', id, releaseId, null],
            );
        const standardEdition = (
            await orm.em
                .getConnection()
                .execute(
                    'select id from editions where album_id = ? and is_standard = 1',
                    [id],
                )
        )[0];
        assert.ok(standardEdition);
        await orm.em
            .getConnection()
            .execute('update copies set edition_id = ? where id = ?', [
                standardEdition.id,
                '00000000-0000-4000-8000-000000000011',
            ]);
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [],
                    confirmRemoval: true,
                })
            ).status,
            200,
        );
        await orm.em
            .getConnection()
            .execute(
                'insert into copies (id, album_id, edition_id, format) values (?, ?, ?, ?)',
                [
                    '00000000-0000-4000-8000-000000000012',
                    id,
                    standardEdition.id,
                    'cd',
                ],
            );
        const remainingRelease = await GET(
            new Request('http://localhost'),
            context,
        );
        assert.equal((await remainingRelease.json()).hasLibrary, true);
        const displayed = await (await getLibrary()).json();
        assert.equal(displayed.length, 1);
        assert.equal(savedAlbumSchema.safeParse(displayed[0]).success, true);
        assert.deepEqual(displayed[0].formats, ['cd']);
        assert.equal(displayed[0].hasUnknownFormat, true);
    } finally {
        await orm.close();
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        rmSync(directory, { recursive: true, force: true });
    }
});
