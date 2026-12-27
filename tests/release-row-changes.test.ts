import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { GET, PATCH, PUT } from '@/app/api/albums/[id]/selections/route';
import { draftEditions } from './support/draft-editions.ts';

const id = '00000000-0000-4000-8000-000000000001';
const standard = '00000000-0000-4000-8000-0000000000e1';
const deluxe = '00000000-0000-4000-8000-0000000000e2';
const cd = '00000000-0000-4000-8000-000000000011';
const vinyl = '00000000-0000-4000-8000-000000000012';
const digital = '00000000-0000-4000-8000-000000000013';
const context = { params: Promise.resolve({ id }) };

type Selections = {
    libraryReleaseIds: string[];
    wishlistReleaseIds: string[];
    editions: {
        id: string;
        libraryFormats: string[] | null;
        wishlistFormats: string[] | null;
    }[];
};

/** Runs `work` on a fresh database with one Album, two Editions and three Releases. */
async function withAlbum(work: () => Promise<void>) {
    const directory = mkdtempSync(join(process.cwd(), '.scratch', 'row-'));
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
            "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition'), (?, ?, 'named', 'Deluxe edition')",
            [standard, id, deluxe, id],
        );
        for (const [releaseId, formats, editionId] of [
            [cd, '["cd"]', standard],
            [vinyl, '["vinyl"]', standard],
            [digital, '["digital"]', deluxe],
        ]) {
            await db.execute(
                'insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, ?, ?, ?)',
                [releaseId, id, 'Album', formats, editionId],
            );
        }
        await work();
    } finally {
        await orm.close();
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
}

function request(method: 'PATCH' | 'PUT', body: unknown) {
    return new Request('http://localhost', {
        method,
        body: JSON.stringify(body),
    });
}

const changeRow = (body: unknown) => PATCH(request('PATCH', body), context);

async function save(body: object) {
    const response = await PUT(
        request('PUT', { draftEditions: await draftEditions(id), ...body }),
        context,
    );
    assert.equal(response.status, 200, await response.clone().text());
}

async function selections(): Promise<Selections> {
    return (await GET(new Request('http://localhost'), context)).json();
}

test('a row action from a stale view keeps the selections saved since', () =>
    withAlbum(async () => {
        // The row's view is loaded before another tab saves Edition-level
        // Copies and wishes; the row action must not replace them.
        const stale = await selections();
        assert.deepEqual(stale.libraryReleaseIds, []);
        await save({
            list: 'library',
            selections: [
                { editionId: standard, formats: ['cd', 'vinyl'] },
                { editionId: deluxe, formats: ['digital'] },
            ],
        });
        await save({
            list: 'wishlist',
            selections: [
                { editionId: deluxe, formats: ['vinyl'] },
                { editionId: standard, formats: null, releaseIds: [vinyl] },
            ],
        });

        const added = await changeRow({
            list: 'library',
            action: 'add',
            releaseId: cd,
        });
        assert.equal(added.status, 200, await added.clone().text());
        const removed = await changeRow({
            list: 'wishlist',
            action: 'remove',
            releaseId: vinyl,
        });
        assert.equal(removed.status, 200, await removed.clone().text());

        const current = await selections();
        assert.deepEqual(current.libraryReleaseIds, [cd]);
        assert.deepEqual(current.wishlistReleaseIds, []);
        assert.deepEqual(
            current.editions.map((edition) => [
                edition.id,
                edition.libraryFormats?.toSorted() ?? null,
                edition.wishlistFormats,
            ]),
            [
                [standard, ['cd', 'vinyl'], null],
                [deluxe, ['digital'], ['vinyl']],
            ],
        );
    }));

test('a row adds a wish for an exact Release and removes it again', () =>
    withAlbum(async () => {
        const added = await changeRow({
            list: 'wishlist',
            action: 'add',
            releaseId: digital,
        });
        assert.equal(added.status, 200);
        assert.deepEqual((await added.json()).wishlistReleaseIds, [digital]);
        // Adding again is harmless.
        await changeRow({
            list: 'wishlist',
            action: 'add',
            releaseId: digital,
        });
        assert.deepEqual((await selections()).wishlistReleaseIds, [digital]);
    }));

test('adding an exact Release to the Library from its row removes its wish', () =>
    withAlbum(async () => {
        await changeRow({ list: 'wishlist', action: 'add', releaseId: cd });
        const added = await changeRow({
            list: 'library',
            action: 'add',
            releaseId: cd,
        });
        const current = await added.json();
        assert.deepEqual(current.libraryReleaseIds, [cd]);
        assert.deepEqual(current.wishlistReleaseIds, []);
    }));

test('a row cannot remove Copies, which is a step in the collection dialog', () =>
    withAlbum(async () => {
        await changeRow({ list: 'library', action: 'add', releaseId: cd });
        const removed = await changeRow({
            list: 'library',
            action: 'remove',
            releaseId: cd,
        });
        assert.equal(removed.status, 400);
        assert.deepEqual((await selections()).libraryReleaseIds, [cd]);
    }));

test('a Release in the Library cannot be wished for', () =>
    withAlbum(async () => {
        await changeRow({ list: 'library', action: 'add', releaseId: cd });

        const fromRow = await changeRow({
            list: 'wishlist',
            action: 'add',
            releaseId: cd,
        });
        assert.equal(fromRow.status, 409);
        assert.match((await fromRow.json()).error, /already in your Library/iu);

        const fromDialog = await PUT(
            request('PUT', {
                list: 'wishlist',
                draftEditions: await draftEditions(id),
                selections: [
                    { editionId: standard, formats: null, releaseIds: [cd] },
                ],
            }),
            context,
        );
        assert.equal(fromDialog.status, 409);
        assert.deepEqual((await selections()).wishlistReleaseIds, []);
    }));
