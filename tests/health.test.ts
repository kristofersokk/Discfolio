import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { GET } from '../src/app/api/health/route.ts';

test('health check creates a usable SQLite database in the configured directory', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-test-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = join(directory, 'config');

    try {
        const response = await GET();
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { status: 'ok' });

        const databasePath = join(directory, 'config', 'discfolio.sqlite');
        const database = new DatabaseSync(databasePath);
        try {
            database.exec('CREATE TABLE example (value TEXT NOT NULL)');
            database
                .prepare('INSERT INTO example (value) VALUES (?)')
                .run('saved');
        } finally {
            database.close();
        }

        assert.equal((await GET()).status, 200);
        const reopenedDatabase = new DatabaseSync(databasePath, {
            readOnly: true,
        });
        try {
            assert.equal(
                reopenedDatabase.prepare('SELECT value FROM example').get()
                    ?.value,
                'saved',
            );
        } finally {
            reopenedDatabase.close();
        }
    } finally {
        if (previousDirectory === undefined) {
            delete process.env.DISCFOLIO_CONFIG_DIR;
        } else {
            process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        }
        rmSync(directory, { recursive: true, force: true });
    }
});

test('health check rejects a corrupt database', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-test-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    writeFileSync(join(directory, 'discfolio.sqlite'), 'not a database');
    process.env.DISCFOLIO_CONFIG_DIR = directory;

    try {
        await assert.rejects(GET());
    } finally {
        if (previousDirectory === undefined) {
            delete process.env.DISCFOLIO_CONFIG_DIR;
        } else {
            process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        }
        rmSync(directory, { recursive: true, force: true });
    }
});

test('health check reports a storage error rather than succeeding', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-test-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const invalidDirectory = join(directory, 'not-a-directory');
    writeFileSync(invalidDirectory, '');
    process.env.DISCFOLIO_CONFIG_DIR = invalidDirectory;

    try {
        await assert.rejects(GET());
    } finally {
        if (previousDirectory === undefined) {
            delete process.env.DISCFOLIO_CONFIG_DIR;
        } else {
            process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        }
        rmSync(directory, { recursive: true, force: true });
    }
});
