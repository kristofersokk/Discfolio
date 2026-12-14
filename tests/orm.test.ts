import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineEntity, p } from '@mikro-orm/core';
import { Migration } from '@mikro-orm/migrations';
import { MikroORM } from '@mikro-orm/sqlite';
import { test } from 'node:test';
import { createDatabaseConfig } from '../src/db/config.ts';

const TestRecord = defineEntity({
    name: 'TestRecord',
    tableName: 'test_records',
    properties: {
        id: p.integer().primary(),
        value: p.string(),
    },
});

class TestMigration extends Migration {
    async up(): Promise<void> {
        this.addSql(
            'create table "test_records" ("id" integer primary key autoincrement, "value" text not null)',
        );
    }
}

test('decorator-free entities and repositories work with SQLite migrations', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-orm-test-'));
    try {
        const config = createDatabaseConfig(directory);
        const orm = await MikroORM.init({
            ...config,
            entities: [TestRecord],
            migrations: {
                snapshot: false,
                migrationsList: [
                    { name: 'Migration20261214000000', class: TestMigration },
                ],
            },
        });
        try {
            await orm.migrator.up();
            const em = orm.em.fork();
            const record = em
                .getRepository(TestRecord)
                .create({ value: 'saved' });
            em.persist(record);
            await em.flush();
        } finally {
            await orm.close();
        }

        const reopened = await MikroORM.init({
            ...config,
            entities: [TestRecord],
        });
        try {
            const saved = await reopened.em
                .fork()
                .getRepository(TestRecord)
                .findOneOrFail({ value: 'saved' });
            assert.equal(saved.value, 'saved');
        } finally {
            await reopened.close();
        }
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});
