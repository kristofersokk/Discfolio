import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig, getDatabasePath } from '@/db/config';
import { TABLE_CHECKS } from '@/db/migration-generator';

type Row = Record<string, unknown>;

// Everything SQLite reports about a table except its CHECK constraints, which
// the entities cannot express; those are compared with TABLE_CHECKS below.
function describeSchema(path: string): Record<string, unknown> {
    const db = new DatabaseSync(path, { readOnly: true });
    try {
        const tables = db
            .prepare(
                "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name <> 'mikro_orm_migrations' order by name",
            )
            .all() as { name: string }[];
        return Object.fromEntries(
            tables.map(({ name }) => {
                const pragma = (query: string) =>
                    db.prepare(`pragma ${query}('${name}')`).all() as Row[];
                return [
                    name,
                    {
                        columns: pragma('table_info')
                            .map((column) => ({
                                name: column.name,
                                type: String(column.type).toLowerCase(),
                                notNull: column.notnull,
                                default: column.dflt_value,
                                primaryKey: column.pk,
                            }))
                            .sort((a, b) =>
                                String(a.name).localeCompare(String(b.name)),
                            ),
                        foreignKeys: pragma('foreign_key_list')
                            .map(
                                (key) =>
                                    `${key.from} -> ${key.table}.${key.to} on update ${key.on_update} on delete ${key.on_delete}`,
                            )
                            .sort(),
                        indexes: pragma('index_list')
                            .filter(
                                (index) =>
                                    !String(index.name).startsWith(
                                        'sqlite_autoindex_',
                                    ),
                            )
                            .map(
                                (index) =>
                                    `${index.unique ? 'unique ' : ''}${index.name} (${(
                                        db
                                            .prepare(
                                                `pragma index_info('${index.name}')`,
                                            )
                                            .all() as Row[]
                                    )
                                        .map((column) => column.name)
                                        .join(', ')})`,
                            )
                            .sort(),
                    },
                ];
            }),
        );
    } finally {
        db.close();
    }
}

function tableSql(path: string): Record<string, string> {
    const db = new DatabaseSync(path, { readOnly: true });
    try {
        const rows = db
            .prepare("select name, sql from sqlite_master where type = 'table'")
            .all() as { name: string; sql: string }[];
        return Object.fromEntries(rows.map((row) => [row.name, row.sql]));
    } finally {
        db.close();
    }
}

function normalizeSql(sql: string): string {
    return sql.toLowerCase().replace(/[`"\s]/gu, '');
}

test('the baseline migration builds the schema the entities describe', async () => {
    const migrated = mkdtempSync(join(tmpdir(), 'discfolio-baseline-'));
    const generated = mkdtempSync(join(tmpdir(), 'discfolio-entities-'));
    try {
        const migratedConfig = createDatabaseConfig(migrated);
        const orm = await MikroORM.init({
            ...migratedConfig,
            migrations: { ...migratedConfig.migrations, snapshot: false },
        });
        try {
            await orm.migrator.up();
        } finally {
            await orm.close();
        }
        const entities = await MikroORM.init(createDatabaseConfig(generated));
        try {
            await entities.schema.create();
        } finally {
            await entities.close();
        }

        const baseline = describeSchema(getDatabasePath(migrated));
        const expected = describeSchema(getDatabasePath(generated)) as Record<
            string,
            { foreignKeys: string[] }
        >;
        // Release discovery keeps the album id as a plain key in its entity,
        // but the table still cascades with the album it belongs to.
        expected.release_discovery!.foreignKeys.push(
            'album_id -> saved_albums.id on update CASCADE on delete CASCADE',
        );
        assert.deepEqual(baseline, expected);

        const sql = tableSql(getDatabasePath(migrated));
        for (const [table, checks] of Object.entries(TABLE_CHECKS)) {
            const body = normalizeSql(sql[table] ?? '');
            for (const check of checks)
                assert.ok(
                    body.includes(normalizeSql(check)),
                    `${table} is missing ${check}`,
                );
        }
        for (const [table, definition] of Object.entries(sql))
            assert.equal(
                normalizeSql(definition).split('check(').length - 1,
                TABLE_CHECKS[table]?.length ?? 0,
                `${table} has unexpected CHECK constraints`,
            );
    } finally {
        rmSync(migrated, { recursive: true, force: true });
        rmSync(generated, { recursive: true, force: true });
    }
});
