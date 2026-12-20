import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { GET as getLibrary } from '@/app/api/library/route';
import { GET as getWishlist } from '@/app/api/wishlist/route';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig, getDatabasePath } from '@/db/config';
import { applyPendingMigrations } from '@/db/startup-migration';
import { previewAlbums, previewWishlistAlbums } from '@/demo-mode/fixtures';

const root = fileURLToPath(new URL('..', import.meta.url));
const script = join(root, 'scripts', 'seed-with-demo-data.mjs');

function runSeedCommand(configDirectory: string) {
    return spawnSync(process.execPath, [script], {
        cwd: root,
        env: { ...process.env, DISCFOLIO_CONFIG_DIR: configDirectory },
        encoding: 'utf8',
    });
}

async function collectionIds(configDirectory: string) {
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = configDirectory;
    try {
        const library: { id: string }[] = await (await getLibrary()).json();
        const wishlist: { id: string }[] = await (await getWishlist()).json();
        return {
            library: library.map(({ id }) => id).sort(),
            wishlist: wishlist.map(({ id }) => id).sort(),
        };
    } finally {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
    }
}

const demoCollection = {
    library: previewAlbums.map(({ id }) => id).sort(),
    wishlist: previewWishlistAlbums.map(({ id }) => id).sort(),
};

function withConfigDirectory(run: (directory: string) => Promise<void>) {
    return async () => {
        const directory = mkdtempSync(join(tmpdir(), 'discfolio-seed-'));
        try {
            await run(join(directory, 'config'));
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
    };
}

test(
    'seed command creates, migrates and fills a missing database with the demo collection',
    withConfigDirectory(async (configDirectory) => {
        const result = runSeedCommand(configDirectory);

        assert.equal(result.status, 0, result.stderr);
        assert.ok(
            result.stdout.includes(getDatabasePath(configDirectory)),
            result.stdout,
        );
        assert.deepEqual(await collectionIds(configDirectory), demoCollection);
    }),
);

test(
    'seed command fills an empty migrated database',
    withConfigDirectory(async (configDirectory) => {
        await applyPendingMigrations({ configDirectory });

        const result = runSeedCommand(configDirectory);

        assert.equal(result.status, 0, result.stderr);
        assert.deepEqual(await collectionIds(configDirectory), demoCollection);
    }),
);

const ownAlbumId = 'f0000000-0000-4000-8000-000000000001';

async function saveOwnCopy(configDirectory: string) {
    await applyPendingMigrations({ configDirectory });
    const orm = await MikroORM.init(createDatabaseConfig(configDirectory));
    try {
        const db = orm.em.getConnection();
        await db.execute(
            `insert into saved_albums
                (id, title, artist, year, credits, catalog_formats, source_ids)
             values (?, 'Own Album', 'Own Artist', '2001', '[]', '[]', ?)`,
            [ownAlbumId, JSON.stringify({ musicbrainz: ownAlbumId })],
        );
        await db.execute(
            `insert into editions
                (id, album_id, name, normalized_name, is_standard)
             values ('f1000000-0000-4000-8000-000000000001', ?, null, '', 1)`,
            [ownAlbumId],
        );
        await db.execute(
            `insert into copies (id, album_id, edition_id, release_id, format)
             values ('f3000000-0000-4000-8000-000000000001', ?,
                     'f1000000-0000-4000-8000-000000000001', null, 'cd')`,
            [ownAlbumId],
        );
    } finally {
        await orm.close();
    }
}

test(
    'seed command refuses a database that holds collection data and leaves it unchanged',
    withConfigDirectory(async (configDirectory) => {
        await saveOwnCopy(configDirectory);

        const result = runSeedCommand(configDirectory);

        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /already holds collection data/u);
        assert.ok(
            result.stderr.includes(getDatabasePath(configDirectory)),
            result.stderr,
        );
        assert.match(result.stderr, /npm run db:destroy/u);
        assert.deepEqual(await collectionIds(configDirectory), {
            library: [ownAlbumId],
            wishlist: [],
        });
    }),
);
