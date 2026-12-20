import assert from 'node:assert/strict';
import {
    cpSync,
    mkdtempSync,
    mkdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';

test('generated migrations have sequential padded names and require a description', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-migration-names-'));
    const migrations = join(directory, 'migrations');
    mkdirSync(migrations);
    writeFileSync(join(migrations, '001-first.ts'), '');
    writeFileSync(join(migrations, '003-third.ts'), '');
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: {
            ...config.migrations,
            path: migrations,
            pathTs: migrations,
            snapshot: false,
        },
    });
    try {
        await assert.rejects(
            orm.migrator.create(undefined, true),
            /description/iu,
        );
        await assert.rejects(
            orm.migrator.create(undefined, true, false, '../bad'),
            /description/iu,
        );
        const result = await orm.migrator.create(
            undefined,
            true,
            false,
            'add-owned-formats',
        );
        assert.equal(result.fileName, '004-add-owned-formats.ts');
        assert.match(
            readFileSync(join(migrations, result.fileName), 'utf8'),
            /class Migration004AddOwnedFormats/u,
        );
        assert.match(
            readFileSync(join(migrations, result.fileName), 'utf8'),
            /name = '004-add-owned-formats'/u,
        );
        const next = await orm.migrator.create(
            undefined,
            true,
            false,
            'add-wishlist',
        );
        assert.equal(next.fileName, '005-add-wishlist.ts');
        const customPath = join(directory, 'other-migrations');
        const custom = await orm.migrator.create(
            customPath,
            true,
            false,
            'custom-location',
        );
        assert.equal(custom.fileName, '001-custom-location.ts');
        assert.match(
            readFileSync(join(customPath, custom.fileName), 'utf8'),
            /class Migration001CustomLocation/u,
        );
    } finally {
        await orm.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

test('numbered migration is discovered and applied once', async () => {
    const directory = mkdtempSync(
        join(tmpdir(), 'discfolio-migration-upgrade-'),
    );
    const config = createDatabaseConfig(directory);
    try {
        const fresh = await MikroORM.init({
            ...config,
            migrations: { ...config.migrations, snapshot: false },
        });
        try {
            assert.deepEqual(
                (await fresh.migrator.up()).map((item) => item.name),
                ['001-create-schema'],
            );
            assert.equal((await fresh.migrator.up()).length, 0);
        } finally {
            await fresh.close();
        }
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});

test('the next generated migration after the baseline is numbered 002', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-migration-next-'));
    const migrations = join(directory, 'migrations');
    cpSync(join(process.cwd(), 'migrations'), migrations, {
        recursive: true,
        filter: (source) => !source.endsWith('.json'),
    });
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: {
            ...config.migrations,
            path: migrations,
            pathTs: migrations,
            snapshot: false,
        },
    });
    try {
        const result = await orm.migrator.create(
            undefined,
            true,
            false,
            'add-owned-formats',
        );
        assert.equal(result.fileName, '002-add-owned-formats.ts');
    } finally {
        await orm.close();
        rmSync(directory, { recursive: true, force: true });
    }
});
