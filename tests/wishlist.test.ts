import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { Migration001CreateSchema } from '@migrations/001-create-schema';
import { PUT as saveSelections } from '@/app/api/albums/[id]/selections/route';
import { GET as listWishlist } from '@/app/api/wishlist/route';
import { GET as getWish } from '@/app/api/wishlist/[id]/route';
import { createDatabaseConfig } from '@/db/config';
import { copyIds, madeFrom } from './support/made-from.ts';
import { unwishEdition, wishForEdition } from './support/wishes.ts';

const id = '00000000-0000-4000-8000-000000000001';
const secondId = '00000000-0000-4000-8000-000000000002';

const details = (albumId: string) => ({
    id: albumId,
    title: albumId === id ? 'Zulu' : 'Alpha',
    artist: 'Artist',
    year: null,
    credits: [],
});

/** Saves the Album's Unknown edition in a list, or removes it without Formats. */
async function save(
    list: 'library' | 'wishlist',
    formats: string[] | undefined,
    albumId = id,
    confirmRemoval = false,
) {
    if (list === 'wishlist')
        return formats
            ? wishForEdition(albumId, null, formats, {
                  album: details(albumId),
              })
            : unwishEdition(albumId, null);
    return saveSelections(
        new Request(`http://localhost/${albumId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                list,
                madeFrom: await madeFrom(albumId),
                album: details(albumId),
                selections: formats ? [{ editionId: null, formats }] : [],
                confirmedCopyIds: confirmRemoval ? await copyIds(albumId) : [],
            }),
        }),
        { params: Promise.resolve({ id: albumId }) },
    );
}

async function wishedFormats(): Promise<string[] | undefined> {
    return (
        await (
            await getWish(new Request('http://localhost'), {
                params: Promise.resolve({ id }),
            })
        ).json()
    )?.formats;
}

test('Wishlist keeps existing data and stays independent of the Library', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-wishlist-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    try {
        const config = createDatabaseConfig(directory);
        const orm = await MikroORM.init({
            ...config,
            migrations: {
                snapshot: false,
                migrationsList: [
                    {
                        name: '001-create-schema',
                        class: Migration001CreateSchema,
                    },
                ],
            },
        });
        try {
            await orm.migrator.up();
        } finally {
            await orm.close();
        }
        assert.equal((await save('library', ['cd'])).status, 200);
        assert.equal((await save('wishlist', ['cd', 'cd'])).status, 400);
        assert.equal((await save('wishlist', ['streaming'])).status, 400);
        assert.equal((await save('wishlist', ['cd', 'vinyl'])).status, 200);
        assert.equal((await save('wishlist', [], secondId)).status, 200);
        assert.deepEqual(
            (await (await listWishlist()).json()).map(
                (album: { title: string }) => album.title,
            ),
            ['Alpha', 'Zulu'],
        );

        const failing = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        failing.exec(
            "create trigger fail_wish_update before update on wishlist_selections begin select raise(fail, 'storage failure'); end",
        );
        failing.close();
        assert.equal((await save('wishlist', [])).status, 500);
        assert.deepEqual(await wishedFormats(), ['vinyl', 'cd']);
        const recovery = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        recovery.exec('drop trigger fail_wish_update');
        recovery.close();
        assert.equal((await save('wishlist', [])).status, 200);
        assert.deepEqual(await wishedFormats(), []);

        // Library changes leave the wish alone, and the other way round.
        assert.equal((await save('library', ['vinyl'], id, true)).status, 200);
        assert.deepEqual(await wishedFormats(), []);
        assert.equal((await save('library', undefined, id, true)).status, 200);
        assert.deepEqual(await wishedFormats(), []);
        assert.equal((await save('library', ['cd'])).status, 200);
        assert.equal((await save('wishlist', undefined)).status, 200);
        assert.equal(await wishedFormats(), undefined);

        const database = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        try {
            database.exec('pragma foreign_keys = on');
            assert.throws(() =>
                database.exec(
                    `insert into wishlist_selections (id, album_id, edition_id, formats) values ('wish', 'missing', 'missing', '[]')`,
                ),
            );
            assert.equal(
                database
                    .prepare(
                        'select count(*) as count from copies where album_id = ?',
                    )
                    .get(id)?.count,
                1,
            );
        } finally {
            database.close();
        }
        assert.equal((await save('wishlist', ['cd'])).status, 200);
        const constraint = new DatabaseSync(
            join(directory, 'discfolio.sqlite'),
        );
        try {
            assert.throws(() =>
                constraint.exec(
                    `update wishlist_selections set formats = '{}' where album_id = '${id}'`,
                ),
            );
        } finally {
            constraint.close();
        }
    } finally {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        rmSync(directory, { recursive: true, force: true });
    }
});
