import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';

const script = fileURLToPath(
    new URL('../scripts/destroy-database.mjs', import.meta.url),
);
const suffixes = ['', '-wal', '-shm', '-journal'];

test('destroy requires confirmation and only removes local database files', () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-destroy-'));
    const data = join(directory, '.data');
    const database = join(data, 'discfolio.sqlite');
    const env = { ...process.env };
    delete env.DISCFOLIO_CONFIG_DIR;
    try {
        mkdirSync(data);
        for (const suffix of suffixes) {
            writeFileSync(`${database}${suffix}`, 'test data');
        }
        const other = join(data, 'keep.txt');
        writeFileSync(other, 'keep');

        const cancelled = spawnSync(process.execPath, [script], {
            windowsHide: true,
            cwd: directory,
            env,
            input: 'no\n',
            encoding: 'utf8',
        });
        assert.equal(cancelled.status, 1, cancelled.stderr);
        assert.match(cancelled.stdout, /discfolio\.sqlite/u);
        for (const suffix of suffixes) {
            assert.equal(existsSync(`${database}${suffix}`), true);
        }

        const closedInput = spawnSync(process.execPath, [script], {
            windowsHide: true,
            cwd: directory,
            env,
            input: '',
            encoding: 'utf8',
        });
        assert.equal(closedInput.status, 1, closedInput.stderr);
        assert.equal(existsSync(database), true);

        const confirmed = spawnSync(process.execPath, [script], {
            windowsHide: true,
            cwd: directory,
            env,
            input: 'destroy\n',
            encoding: 'utf8',
        });
        assert.equal(confirmed.status, 0, confirmed.stderr);
        for (const suffix of suffixes) {
            assert.equal(existsSync(`${database}${suffix}`), false);
        }
        assert.equal(existsSync(other), true);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});

test('destroy uses the configured database and migrations recreate it', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-destroy-config-'));
    const configured = join(directory, 'configured');
    const defaultData = join(directory, '.data');
    const defaultDatabase = join(defaultData, 'discfolio.sqlite');
    const databaseConfig = createDatabaseConfig(configured);
    const config = {
        ...databaseConfig,
        migrations: { ...databaseConfig.migrations, snapshot: false },
    };
    try {
        mkdirSync(defaultData);
        writeFileSync(defaultDatabase, 'keep');
        const original = await MikroORM.init(config);
        try {
            await original.migrator.up();
        } finally {
            await original.close();
        }

        const result = spawnSync(process.execPath, [script], {
            windowsHide: true,
            cwd: directory,
            env: { ...process.env, DISCFOLIO_CONFIG_DIR: configured },
            input: 'destroy\n',
            encoding: 'utf8',
        });
        assert.equal(result.status, 0, result.stderr);
        assert.ok(result.stdout.includes(join(configured, 'discfolio.sqlite')));
        assert.equal(existsSync(join(configured, 'discfolio.sqlite')), false);
        assert.equal(existsSync(defaultDatabase), true);

        const fresh = await MikroORM.init(config);
        try {
            assert.ok((await fresh.migrator.up()).length > 0);
        } finally {
            await fresh.close();
        }
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});
