import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { register } from 'tsx/esm/api';

register();
const { createDatabaseConfig } = await import('@/db/config');
const { GET: getSaved, POST } =
    await import('@/app/api/albums/[id]/discogs-selections/route');
const { GET } = await import('@/app/api/albums/[id]/selections/route');
const { GET: getLibrary } = await import('@/app/api/library/route');
const { GET: getWishlist } = await import('@/app/api/wishlist/route');
const { GET: getReleases } =
    await import('@/app/api/albums/[id]/releases/route');

const albumId = '00000000-0000-4000-8000-000000000001';
const context = { params: Promise.resolve({ id: albumId }) };

test('a Discogs Release can be saved to both lists without retaining provider metadata or assigning an Edition', async () => {
    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'discogs-save-'),
    );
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
            [albumId, 'Album', 'Artist', '[]'],
        );
        for (const list of ['library', 'wishlist', 'wishlist']) {
            const response = await POST(
                new Request('http://localhost', {
                    method: 'POST',
                    body: JSON.stringify({ list, releaseId: '12345' }),
                }),
                context,
            );
            assert.equal(response.status, 200, await response.clone().text());
        }
        const selections = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.equal(selections.libraryReleaseIds.length, 1);
        assert.deepEqual(
            selections.wishlistReleaseIds,
            selections.libraryReleaseIds,
        );
        assert.equal((await (await getLibrary()).json())[0].id, albumId);
        assert.equal((await (await getWishlist()).json())[0].id, albumId);
        const releases = await db.execute('select * from catalog_releases');
        assert.equal(releases.length, 1);
        assert.ok(releases[0]);
        assert.deepEqual(JSON.parse(releases[0].source_ids), {
            discogs: '12345',
        });
        assert.deepEqual(JSON.parse(releases[0].metadata_values), {});
        assert.equal(releases[0].edition_id, null);
        assert.equal(releases[0].standard, 0);
        assert.equal(
            (await db.execute('select count(*) as count from editions'))[0]
                ?.count,
            0,
        );
        assert.equal(
            (await db.execute('select edition_id from copies'))[0]?.edition_id,
            null,
        );
        assert.equal(
            (await db.execute('select edition_id from wishlist_selections'))[0]
                ?.edition_id,
            null,
        );
        await db.execute(
            'update catalog_releases set title = ?, metadata_values = ? where id = ?',
            [
                'My correction',
                JSON.stringify({ title: { user: 'My correction' } }),
                releases[0].id,
            ],
        );
        const key = process.env.DISCOGS_CONSUMER_KEY;
        const secret = process.env.DISCOGS_CONSUMER_SECRET;
        const fetchBefore = globalThis.fetch;
        try {
            delete process.env.DISCOGS_CONSUMER_KEY;
            delete process.env.DISCOGS_CONSUMER_SECRET;
            let result = await (
                await getSaved(new Request('http://localhost'), context)
            ).json();
            assert.equal(result[0].status, 'missing-credentials');
            assert.equal(result[0].releaseId, '12345');
            assert.equal(result[0].release, null);
            process.env.DISCOGS_CONSUMER_KEY = 'test-key';
            process.env.DISCOGS_CONSUMER_SECRET = 'test-secret';
            globalThis.fetch = async () =>
                Response.json({
                    id: 12345,
                    title: 'Fresh title',
                    formats: [],
                    notes: 'Fresh note',
                });
            result = await (
                await getSaved(new Request('http://localhost'), context)
            ).json();
            assert.equal(result[0].release.title, 'Fresh title');
            assert.equal(result[0].release.notes, 'Fresh note');
            globalThis.fetch = async () => new Response(null, { status: 403 });
            result = await (
                await getSaved(new Request('http://localhost'), context)
            ).json();
            assert.equal(result[0].release, null);
            assert.equal(result[0].status, 'permission');
            const cached = await (
                await getReleases(new Request('http://localhost'), context)
            ).json();
            assert.equal(cached.releases[0].title, 'My correction');
            assert.equal(
                cached.releases[0].metadataValues.title.user,
                'My correction',
            );
        } finally {
            globalThis.fetch = fetchBefore;
            if (key === undefined) delete process.env.DISCOGS_CONSUMER_KEY;
            else process.env.DISCOGS_CONSUMER_KEY = key;
            if (secret === undefined)
                delete process.env.DISCOGS_CONSUMER_SECRET;
            else process.env.DISCOGS_CONSUMER_SECRET = secret;
        }
    } finally {
        await orm.close();
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
});
