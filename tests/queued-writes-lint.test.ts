import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, test } from 'node:test';

const root = resolve('.');
const dir = mkdtempSync(join(tmpdir(), 'queued-writes-'));
after(() => rmSync(dir, { recursive: true, force: true }));

// The project's own configuration, so that the test covers which files the
// rule applies to.
const config = join(dir, '.oxlintrc.json');
writeFileSync(
    config,
    readFileSync(join(root, '.oxlintrc.json'), 'utf8')
        .replace(
            './scripts/lint/discfolio-plugin.mjs',
            join(root, 'scripts/lint/discfolio-plugin.mjs').replaceAll(
                '\\',
                '/',
            ),
        )
        .replace(
            './node_modules',
            `${root.replaceAll('\\', '/')}/node_modules`,
        ),
);

/** Lints the sources, each in a file of its own, and returns the refused. */
function refused(sources: string[], path = 'src/library/case.ts'): string[] {
    const files = sources.map((source, index) => {
        const file = join(dir, path.replace('case', `case-${index}`));
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, source);
        return file;
    });
    const result = spawnSync(
        process.execPath,
        [
            join(root, 'node_modules/oxlint/bin/oxlint'),
            '-c',
            config,
            '-f',
            'json',
            ...files,
        ],
        { encoding: 'utf8', cwd: dir, windowsHide: true },
    );
    const {
        diagnostics,
    }: { diagnostics: { code: string; filename: string }[] } = JSON.parse(
        result.stdout,
    );
    return sources.filter((_, index) =>
        diagnostics.some(
            ({ code, filename }) =>
                code === 'discfolio(queued-writes)' &&
                filename
                    .replaceAll('\\', '/')
                    .endsWith(path.replace('case', `case-${index}`)),
        ),
    );
}

const outsideTheQueue = [
    'await orm.em.fork().transactional(async (em) => { await em.flush(); });',
    'await orm.em.fork().upsert(A, {});',
    'await orm.em.fork().insert(A, {});',
    'await orm.em.fork().nativeUpdate(A, {}, {});',
    'await orm.em.fork().nativeDelete(A, {});',
    'const em = orm.em.fork(); em.persist(a); await em.flush();',
    'const albums = orm.em.fork().getRepository(A); await albums.upsert({});',
    "await orm.em.getConnection().execute('delete from copies');",
    'await orm.em.getConnection().execute(`update copies set format = null`);',
    'await orm.em.getConnection().execute(sql);',
    "await orm.em.fork().createQueryBuilder(A).update({}).execute('run');",
    'await orm.em.getKysely().deleteFrom(a).execute();',
    'export async function store(em: EntityManager) { await em.flush(); }',
    // On a connection other than the queued write's own.
    'await queueWrite(orm, async (em) => { await other.em.flush(); });',
    'await queueWrite(orm, async (em) => { await em.fork().flush(); });',
    'store(orm.em.fork() as WriteEntityManager);',
    "import Database from 'better-sqlite3'; new Database('a');",
    "import { DatabaseSync } from 'node:sqlite'; new DatabaseSync('a');",
    "const { default: Database } = await import('better-sqlite3');",
    'store(<WriteEntityManager>orm.em.fork());',
    'await orm.migrator.up();',
    'await orm.schema.update();',
    'await orm.seeder.seed(A);',
];

// Reads that would wait for the connection the write holds.
const besideTheWrite = [
    'await queueWrite(orm, async (em) => { await orm.em.fork().findOne(A, {}); });',
    'await queueWrite(orm, async () => { const all = async () => orm.em.fork().find(A, {}); await all(); });',
    'await queueWrite(orm, async (em) => { const other = await MikroORM.init(config); });',
    'export async function store(em: WriteEntityManager) { await em.fork().findOne(A, {}); }',
];

test('a write outside the queue fails', () => {
    assert.deepEqual(refused(outsideTheQueue), outsideTheQueue);
});

test('a queued write that reads on another entity manager fails', () => {
    assert.deepEqual(refused(besideTheWrite), besideTheWrite);
});

test('queued writes and reads pass', () => {
    assert.deepEqual(
        refused([
            'await queueWrite(orm, (em) => em.upsert(A, {}));',
            'await queueWrite(orm, async (em) => { em.persist(a); await em.flush(); });',
            'await queueWrite(orm, async (em) => { const albums = em.getRepository(A); await albums.upsert({}); });',
            'await queueWrite(orm, async (em) => { const run = () => em.execute(sql); await run(); });',
            "export async function store(em: WriteEntityManager) { await em.getConnection().execute('delete from copies'); }",
            'await orm.em.fork().findOne(A, {});',
            'const orm = await MikroORM.init(config); await queueWrite(orm, (em) => em.upsert(A, {}));',
            'definition.schema.parse(input);',
            "await orm.em.getConnection().execute('select 1');",
            'await em.execute<Row[]>(`select id from editions where ${unused}`, [id]);',
            "await orm.em.getConnection().execute('PRAGMA schema_version');",
        ]),
        [],
    );
});

test('the rule covers all of src except the startup migration and the queue', () => {
    const write = ['await orm.em.fork().flush();'];
    assert.deepEqual(refused(write, 'src/app/api/case/route.ts'), write);
    assert.deepEqual(refused(write, 'src/demo-mode/case.ts'), write);
    assert.deepEqual(refused(write, 'tests/case.ts'), []);
    assert.deepEqual(refused(write, 'src/db/startup-migration.ts'), []);
    assert.deepEqual(refused(write, 'src/db/write-queue.ts'), []);
});
