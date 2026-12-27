import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { queueWrite } from '@/db/write-queue';

mkdirSync('.scratch', { recursive: true });
const directory = mkdtempSync(join(process.cwd(), '.scratch', 'write-queue-'));
const connect = () => MikroORM.init(createDatabaseConfig(directory));
// Two connections, as two requests have.
const first = await connect();
const second = await connect();
await first.em.getConnection().execute('create table notes (text text)');

after(async () => {
    await first.close();
    await second.close();
    rmSync(directory, { recursive: true, force: true });
});

const add = (orm: MikroORM, text: string) =>
    queueWrite(orm, (em) =>
        em.execute('insert into notes (text) values (?)', [text], 'run'),
    );

/** The stored notes that start with the prefix, oldest first. */
async function notes(prefix: string): Promise<string[]> {
    const rows = await first.em
        .getConnection()
        .execute<{ text: string }[]>(
            'select text from notes where text like ? order by rowid',
            [`${prefix}%`],
        );
    return rows.map(({ text }) => text);
}

test('writes run one at a time in the order they arrive', async () => {
    const events: string[] = [];
    await Promise.all(
        [first, second, first].map((orm, index) =>
            queueWrite(orm, async (em) => {
                events.push(`start ${index}`);
                await em.execute('select 1');
                await new Promise((done) => setImmediate(done));
                events.push(`end ${index}`);
            }),
        ),
    );
    assert.deepEqual(events, [
        'start 0',
        'end 0',
        'start 1',
        'end 1',
        'start 2',
        'end 2',
    ]);
});

test('a write returns its result once it is stored', async () => {
    const result = await queueWrite(first, async (em) => {
        await em.execute(
            "insert into notes (text) values ('result')",
            [],
            'run',
        );
        return 'done';
    });
    assert.equal(result, 'done');
    assert.deepEqual(await notes('result'), ['result']);
});

test('a failed write is undone, reaches its caller and lets later writes run', async () => {
    const failed = queueWrite(first, async (em) => {
        await em.execute(
            "insert into notes (text) values ('fail 1')",
            [],
            'run',
        );
        throw new Error('This write failed.');
    });
    const later = add(second, 'fail 2');
    await assert.rejects(failed, /^Error: This write failed\.$/);
    await later;
    assert.deepEqual(await notes('fail'), ['fail 2']);
});

test(
    'a write started inside another write is refused instead of waiting forever',
    { timeout: 10_000 },
    async () => {
        await assert.rejects(
            queueWrite(first, () => add(second, 'nested')),
            /inside another queued write/,
        );
        await add(second, 'nested later');
        assert.deepEqual(await notes('nested'), ['nested later']);
    },
);

test(
    'work that outlives its write uses its own database connection',
    { timeout: 3000 },
    async () => {
        // A database of its own shows which connection the late work uses.
        const lateDirectory = join(directory, 'late');
        const config = createDatabaseConfig(lateDirectory);
        const setup = await MikroORM.init(config);
        await setup.em
            .getConnection()
            .execute('create table notes (text text)');
        await setup.close();
        const ended = Promise.withResolvers<void>();
        const lateWork = async () => {
            await ended.promise;
            const orm = await MikroORM.init(
                createDatabaseConfig(lateDirectory),
            );
            try {
                await add(orm, 'late');
                return await orm.em.fork().execute('select text from notes');
            } finally {
                await orm.close();
            }
        };
        let late: Promise<unknown> | undefined;
        const outer = await connect();
        await queueWrite(outer, async () => {
            late = lateWork();
        });
        await outer.close();
        ended.resolve();
        assert.deepEqual(await late, [{ text: 'late' }]);
        assert.deepEqual(await notes('late'), []);
        assert.equal(await outer.isConnected(), false);
    },
);

test('a second copy of the module shares the queue', async () => {
    const url = `${pathToFileURL(resolve('src/db/write-queue.ts')).href}?copy`;
    const copy: typeof import('@/db/write-queue') = await import(url);
    assert.notEqual(copy.queueWrite, queueWrite);
    const release = Promise.withResolvers<void>();
    const events: string[] = [];
    const holding = queueWrite(first, async () => {
        await release.promise;
        events.push('first');
    });
    const waiting = copy.queueWrite(second, async () => {
        events.push('second');
    });
    await second.em.getConnection().execute('select 1');
    release.resolve();
    await Promise.all([holding, waiting]);
    assert.deepEqual(events, ['first', 'second']);
    await assert.rejects(
        queueWrite(first, () => copy.queueWrite(second, async () => {})),
        /inside another queued write/,
    );
});
