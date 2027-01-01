import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { GET as getLibrary } from '@/app/api/library/route';
import { GET } from '@/app/api/library/[id]/route';
import { PUT as saveSelections } from '@/app/api/albums/[id]/selections/route';
import { createDatabaseConfig } from '@/db/config';
import { Migration001CreateSchema } from '@migrations/001-create-schema';
import { copyIds, madeFrom } from './support/made-from.ts';

const id = '00000000-0000-4000-8000-000000000001';
const artistId = '00000000-0000-4000-8000-000000000002';
const secondId = '00000000-0000-4000-8000-000000000003';
const context = { params: Promise.resolve({ id }) };

function album(albumId: string) {
    return {
        id: albumId,
        title: albumId === id ? 'Kid A' : 'Another album',
        artist: 'Radiohead & Guest',
        year: '2000',
        credits: [
            { id: artistId, name: 'Radiohead', joinPhrase: ' & ' },
            { id: null, name: 'Guest', joinPhrase: '' },
        ],
    };
}

/** Saves the Album's Unknown edition in the Library with these formats. */
async function update(formats: string[], albumId = id, confirmRemoval = false) {
    // Without a database, the save itself is to fail.
    const opened = await madeFrom(albumId).catch(() => ({
        editions: [],
        entryIds: [],
    }));
    return saveSelections(
        new Request(`http://localhost/api/albums/${albumId}/selections`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                list: 'library',
                madeFrom: opened,
                album: album(albumId),
                selections: formats.length
                    ? [{ editionId: null, formats }]
                    : [],
                confirmedCopyIds: confirmRemoval ? await copyIds(albumId) : [],
            }),
        }),
        { params: Promise.resolve({ id: albumId }) },
    );
}

async function savedFormats(): Promise<string[] | undefined> {
    return (await (await GET(new Request('http://localhost'), context)).json())
        ?.formats;
}

test('Library persists and edits formats offline, keeps existing data and confirms removals', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-library-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    try {
        const existing = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        existing.exec(
            "create table existing_data (value text); insert into existing_data values ('preserved')",
        );
        existing.close();
        const orm = await MikroORM.init({
            ...createDatabaseConfig(directory),
            migrations: {
                snapshot: false,
                migrationsList: [
                    {
                        name: '001-create-schema',
                        class: Migration001CreateSchema,
                    },
                ],
            },
        });
        try {
            assert.equal(
                (await orm.em.getConnection().execute('pragma foreign_keys'))[0]
                    ?.foreign_keys,
                1,
            );
            await orm.migrator.up();
        } finally {
            await orm.close();
        }

        assert.equal((await update(['streaming'])).status, 400);
        assert.equal((await update(['cd', 'cd'])).status, 400);

        const added = await update(['vinyl', 'cd']);
        assert.equal(added.status, 200, await added.clone().text());
        assert.equal((await update(['cd'], secondId)).status, 200);
        assert.deepEqual(
            (await (await getLibrary()).json()).map(
                (entry: { title: string }) => entry.title,
            ),
            ['Another album', 'Kid A'],
        );
        assert.deepEqual(
            (await (await GET(new Request('http://localhost'), context)).json())
                .credits,
            album(id).credits,
        );

        const constraintCheck = new DatabaseSync(
            join(directory, 'discfolio.sqlite'),
        );
        try {
            assert.throws(() =>
                constraintCheck.exec("update copies set format = 'streaming'"),
            );
            constraintCheck.exec(
                "create trigger fail_insert before insert on copies begin select raise(fail, 'storage failure'); end",
            );
        } finally {
            constraintCheck.close();
        }
        assert.equal((await update(['vinyl', 'cd', 'digital'])).status, 500);
        assert.deepEqual((await savedFormats())?.sort(), ['cd', 'vinyl']);
        const recovery = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        recovery.exec('drop trigger fail_insert');
        recovery.close();

        const merged = await update(['vinyl', 'cd', 'digital']);
        assert.equal(merged.status, 200);
        assert.deepEqual((await savedFormats())?.sort(), [
            'cd',
            'digital',
            'vinyl',
        ]);

        const refused = await update(['cassette']);
        assert.equal(refused.status, 409);
        assert.deepEqual((await savedFormats())?.sort(), [
            'cd',
            'digital',
            'vinyl',
        ]);
        assert.equal((await update(['cassette'], id, true)).status, 200);
        assert.deepEqual(await savedFormats(), ['cassette']);
        assert.equal((await update([], id, true)).status, 200);
        assert.equal(
            await (await GET(new Request('http://localhost'), context)).json(),
            null,
        );

        const database = new DatabaseSync(join(directory, 'discfolio.sqlite'));
        try {
            assert.equal(
                database
                    .prepare(
                        'select count(*) as count from copies where album_id = ?',
                    )
                    .get(id)?.count,
                0,
            );
            assert.equal(
                database.prepare('select value from existing_data').get()
                    ?.value,
                'preserved',
            );
            database.exec('pragma foreign_keys = on');
            assert.throws(() =>
                database.exec(
                    `insert into copies (id, album_id, edition_id, format) values ('copy', 'missing', 'missing', 'cd')`,
                ),
            );
        } finally {
            database.close();
        }
    } finally {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        rmSync(directory, { recursive: true, force: true });
    }
});

test('Library reports storage errors instead of claiming success', async (t) => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-library-error-'));
    const previous = process.env.DISCFOLIO_CONFIG_DIR;
    const invalid = join(directory, 'file');
    const errorLog = t.mock.method(console, 'error', () => {});
    writeFileSync(invalid, '');
    process.env.DISCFOLIO_CONFIG_DIR = invalid;
    try {
        assert.equal((await update(['cd'])).status, 500);
        assert.equal((await getLibrary()).status, 500);
        const calls = errorLog.mock.calls;
        assert.equal(calls.length, 2);
        assert.equal(
            calls[0]?.arguments[0],
            'Edition selections saving failed:',
        );
        assert.equal(calls[1]?.arguments[0], 'Library loading failed:');
        for (const call of calls) {
            const error: unknown = call.arguments[1];
            assert.ok(error instanceof Error);
            assert.ok('code' in error);
            assert.equal(error.code, 'EEXIST');
        }
    } finally {
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
});
