import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { GET, PUT } from '@/app/api/albums/[id]/selections/route';
import { GET as getLibrary } from '@/app/api/library/route';
import { GET as getWishlist } from '@/app/api/wishlist/route';
import { GET as getSavedAlbum } from '@/app/api/library/[id]/route';
import { GET as getWishedAlbum } from '@/app/api/wishlist/[id]/route';
import { savedAlbumSchema } from '@/library/schemas';
import { draftEditions } from './support/draft-editions.ts';

const id = '00000000-0000-4000-8000-000000000001';
const context = { params: Promise.resolve({ id }) };
const standardId = '00000000-0000-4000-8000-0000000000e1';
type Row = {
    id: string;
    libraryFormats: string[] | null;
    wishlistFormats: string[] | null;
};

async function save(body: object) {
    return PUT(
        new Request(`http://localhost/api/albums/${id}/selections`, {
            method: 'PUT',
            body: JSON.stringify({
                draftEditions: await draftEditions(id),
                ...body,
            }),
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
                    selections: [{ editionId: null, formats: [] }],
                })
            ).status,
            400,
        );
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [{ editionId: null, formats: ['cd', 'vinyl'] }],
                })
            ).status,
            200,
        );
        const result = await GET(new Request('http://localhost'), context);
        const data = await result.json();
        // The Album had no Editions, so its Unknown edition was created.
        assert.deepEqual(
            data.editions.map((edition: { kind: string }) => edition.kind),
            ['unknown'],
        );
        const unknownId: string = data.editions[0].id;
        await orm.em
            .getConnection()
            .execute(
                "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition')",
                [standardId, id],
            );
        // A derived Edition is shown only while something uses it.
        await orm.em
            .getConnection()
            .execute(
                "insert into catalog_releases (id, album_id, edition_id, title, formats) values ('00000000-0000-4000-8000-0000000000a1', ?, ?, 'Standard Release', '[]')",
                [id, standardId],
            );
        const unknownOf = (editions: Row[]): Row => {
            const edition = editions.find((item) => item.id === unknownId);
            assert.ok(edition);
            return edition;
        };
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
                    selections: [
                        { editionId: unknownId, formats: ['cd', 'vinyl'] },
                    ],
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
                    selections: [{ editionId: unknownId, formats: [] }],
                })
            ).status,
            200,
        );
        const wishes = await GET(new Request('http://localhost'), context);
        const wished = unknownOf((await wishes.json()).editions);
        assert.deepEqual(wished.wishlistFormats, []);
        assert.deepEqual(wished.libraryFormats?.sort(), ['cd', 'vinyl']);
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
                        { editionId: unknownId, formats: ['cd', 'vinyl'] },
                        { editionId: standardId, formats: ['digital'] },
                    ],
                })
            ).status,
            200,
        );
        const sorted = await GET(new Request('http://localhost'), context);
        assert.deepEqual(
            (await sorted.json()).editions.map(
                (edition: { name: string }) => edition.name,
            ),
            ['Standard edition', 'Unknown edition'],
        );
        const remaining = [{ editionId: standardId, formats: ['digital'] }];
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
                        { editionId: standardId, formats: ['cd'] },
                        { editionId: standardId, formats: ['vinyl'] },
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
                            editionId: standardId,
                            formats: ['cassette', 'cassette'],
                        },
                    ],
                })
            ).status,
            400,
        );
        assert.equal(
            (
                await save({
                    list: 'library',
                    selections: [
                        ...remaining,
                        { editionId: unknownId, formats: ['cd'] },
                    ],
                })
            ).status,
            200,
        );
        assert.deepEqual(
            unknownOf(
                (
                    await (
                        await GET(new Request('http://localhost'), context)
                    ).json()
                ).editions,
            ).libraryFormats,
            ['cd'],
        );
        assert.equal(
            (
                await save({
                    list: 'wishlist',
                    selections: [
                        { editionId: unknownId, formats: [] },
                        { editionId: standardId, formats: ['cd'] },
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
                            editionId: unknownId,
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
        const unchanged = unknownOf((await rolledBack.json()).editions);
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
                        {
                            editionId: unknownId,
                            formats: ['cd'],
                            removeWish: true,
                        },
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
        assert.equal(unknownOf(independent).wishlistFormats, null);
        assert.deepEqual(
            independent.find((edition: Row) => edition.id === standardId)
                .wishlistFormats,
            ['cd'],
        );
        const releaseId = '00000000-0000-4000-8000-000000000010';
        await orm.em
            .getConnection()
            .execute(
                'insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, ?, ?, ?)',
                [releaseId, id, 'Unknown format', '[]', unknownId],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into copies (id, album_id, edition_id, release_id, format) values (?, ?, ?, ?, ?)',
                [
                    '00000000-0000-4000-8000-000000000011',
                    id,
                    unknownId,
                    releaseId,
                    null,
                ],
            );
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
                ['00000000-0000-4000-8000-000000000012', id, unknownId, 'cd'],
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
