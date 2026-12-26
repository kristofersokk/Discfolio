import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig, getDatabasePath } from '@/db/config';

type Row = Record<string, unknown>;

// Each CHECK constraint with its name, or `unnamed` for one without.
function tableChecks(sql: string): string[] {
    const checks: string[] = [];
    for (const match of sql.matchAll(
        /(?:constraint\s+[`"](\w+)[`"]\s+)?\bcheck\s*\(/giu,
    )) {
        const start = match.index + match[0].length;
        let depth = 1;
        let end = start;
        for (; depth > 0 && end < sql.length; end++) {
            if (sql[end] === '(') depth++;
            if (sql[end] === ')') depth--;
        }
        checks.push(`${match[1] ?? 'unnamed'}: ${sql.slice(start, end - 1)}`);
    }
    return checks.sort();
}

// Everything SQLite reports about a table, and its CHECK constraints, which no
// pragma lists, from its SQL.
function describeSchema(path: string): Record<string, unknown> {
    const db = new DatabaseSync(path, { readOnly: true });
    try {
        const tables = db
            .prepare(
                "select name, sql from sqlite_master where type = 'table' and name not like 'sqlite_%' and name <> 'mikro_orm_migrations' order by name",
            )
            .all() as { name: string; sql: string }[];
        return Object.fromEntries(
            tables.map(({ name, sql }) => {
                const pragma = (query: string) =>
                    db.prepare(`pragma ${query}('${name}')`).all() as Row[];
                return [
                    name,
                    {
                        checks: tableChecks(sql),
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
    } finally {
        rmSync(migrated, { recursive: true, force: true });
        rmSync(generated, { recursive: true, force: true });
    }
});

test('an unchanged database needs no new migration', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-unchanged-'));
    const migrations = join(directory, 'migrations');
    cpSync(join(process.cwd(), 'migrations'), migrations, {
        recursive: true,
        filter: (source) => !source.endsWith('.json'),
    });
    symlinkSync(
        join(process.cwd(), 'node_modules'),
        join(directory, 'node_modules'),
        'junction',
    );
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: {
            ...config.migrations,
            path: migrations,
            pathTs: migrations,
            // Applying migrations writes the snapshot that the next
            // generated migration is compared with.
            snapshot: true,
        },
    });
    try {
        await orm.migrator.up();
        const { diff } = await orm.migrator.create(
            undefined,
            false,
            false,
            'unchanged',
        );
        assert.deepEqual(diff.up, []);
    } finally {
        await orm.close();
        rmSync(directory, { recursive: true, force: true });
    }
});
