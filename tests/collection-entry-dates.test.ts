import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { GET as getLibrary } from '@/app/api/library/route';
import { PUT as saveSelections } from '@/app/api/albums/[id]/selections/route';
import { GET as getWishlist } from '@/app/api/wishlist/route';
import { createDatabaseConfig } from '@/db/config';
import { draftEditions } from './support/draft-editions.ts';

const legacyId = '00000000-0000-4000-8000-000000000001';
const albumId = '00000000-0000-4000-8000-000000000002';
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const legacyDate = '2000-01-01T00:00:00.000Z';

async function save(
    id: string,
    list: 'library' | 'wishlist',
    selections: Array<{ editionId: null; formats: string[] }>,
) {
    return saveSelections(
        new Request(`http://localhost/api/albums/${id}/selections`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                list,
                draftEditions: await draftEditions(id),
                selections,
                confirmRemoval: true,
            }),
        }),
        context(id),
    );
}

test('new entries receive dates, edits preserve dates, removals reset dates, and undated rows stay undated', async () => {
    const directory = mkdtempSync(join(process.cwd(), '.scratch', 'dates-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    const orm = await MikroORM.init({
        ...createDatabaseConfig(directory),
        migrations: {
            ...createDatabaseConfig(directory).migrations,
            snapshot: false,
        },
    });
    try {
        await orm.migrator.up();
        await orm.em
            .getConnection()
            .execute(
                'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                [legacyId, 'Legacy', 'Artist', '[]'],
            );
        await orm.em
            .getConnection()
            .execute(
                "insert into editions (id, album_id, kind, name) values ('00000000-0000-4000-8000-0000000000e1', ?, 'unknown', 'Unknown edition')",
                [legacyId],
            );
        await orm.em
            .getConnection()
            .execute(
                "insert into copies (id, album_id, edition_id, format) values ('00000000-0000-4000-8000-0000000000c1', ?, '00000000-0000-4000-8000-0000000000e1', 'cd')",
                [legacyId],
            );
        await orm.em
            .getConnection()
            .execute(
                'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                [albumId, 'New', 'Artist', '[]'],
            );

        assert.equal(
            (await (await getLibrary()).json()).find(
                (entry: { id: string }) => entry.id === legacyId,
            ).dateAdded,
            null,
        );
        assert.equal(
            (
                await save(legacyId, 'library', [
                    { editionId: null, formats: ['cd'] },
                ])
            ).status,
            200,
        );
        assert.equal(
            (await (await getLibrary()).json()).find(
                (entry: { id: string }) => entry.id === legacyId,
            ).dateAdded,
            null,
        );

        assert.equal(
            (
                await save(albumId, 'library', [
                    { editionId: null, formats: ['cd'] },
                ])
            ).status,
            200,
        );
        const createdLibrary = (await (await getLibrary()).json()).find(
            (entry: { id: string }) => entry.id === albumId,
        );
        assert.ok(Number.isFinite(Date.parse(createdLibrary.dateAdded)));

        await orm.em
            .getConnection()
            .execute('update copies set date_added = ? where album_id = ?', [
                legacyDate,
                albumId,
            ]);
        assert.equal(
            (
                await save(albumId, 'library', [
                    { editionId: null, formats: ['cd'] },
                ])
            ).status,
            200,
        );
        assert.equal(
            (await (await getLibrary()).json()).find(
                (entry: { id: string }) => entry.id === albumId,
            ).dateAdded,
            legacyDate,
        );
        assert.equal((await save(albumId, 'library', [])).status, 200);
        assert.equal(
            (
                await save(albumId, 'library', [
                    { editionId: null, formats: ['cd'] },
                ])
            ).status,
            200,
        );
        assert.ok(
            Date.parse(
                (await (await getLibrary()).json()).find(
                    (entry: { id: string }) => entry.id === albumId,
                ).dateAdded,
            ) > Date.parse(legacyDate),
        );

        const wishAdded = await save(albumId, 'wishlist', [
            { editionId: null, formats: [] },
        ]);
        assert.equal(wishAdded.status, 200);
        await orm.em
            .getConnection()
            .execute(
                'update wishlist_selections set date_added = ? where album_id = ?',
                [legacyDate, albumId],
            );
        assert.equal(
            (
                await save(albumId, 'wishlist', [
                    { editionId: null, formats: [] },
                ])
            ).status,
            200,
        );
        assert.equal(
            (await (await getWishlist()).json()).find(
                (entry: { id: string }) => entry.id === albumId,
            ).dateAdded,
            legacyDate,
        );
        assert.equal((await save(albumId, 'wishlist', [])).status, 200);
        assert.equal(
            (
                await save(albumId, 'wishlist', [
                    { editionId: null, formats: [] },
                ])
            ).status,
            200,
        );
        assert.ok(
            Date.parse(
                (await (await getWishlist()).json()).find(
                    (entry: { id: string }) => entry.id === albumId,
                ).dateAdded,
            ) > Date.parse(legacyDate),
        );
    } finally {
        await orm.close();
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        rmSync(directory, { recursive: true, force: true });
    }
});
