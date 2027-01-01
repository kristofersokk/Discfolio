import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { DELETE, PUT } from '@/app/api/albums/[id]/selections/route';
import { createDatabaseConfig } from '@/db/config';
import { copyIds, madeFrom } from './support/made-from.ts';

const id = '00000000-0000-4000-8000-000000000001';
const standard = '00000000-0000-4000-8000-0000000000e1';
const deluxe = '00000000-0000-4000-8000-0000000000e2';
const cd = '00000000-0000-4000-8000-000000000011';
const vinyl = '00000000-0000-4000-8000-000000000012';

type Table = 'copies' | 'wishlist_selections';
type Target = { edition: string | null; release?: string; format?: string };
type Entry = { id: string } & Record<string, string | null>;

/** Adds and deletes entries as another tab would, without a request here. */
type OtherTab = {
    add: (table: Table, target: Target) => Promise<string>;
    remove: (table: Table, entryId: string) => Promise<unknown>;
    move: (copyId: string, edition: string) => Promise<unknown>;
    /** Moves a Release and its Copy to another Album, as "Move here" does. */
    moveToOtherAlbum: (copyId: string, release: string) => Promise<void>;
    saved: () => Promise<Record<Table, Entry[]>>;
};

/**
 * Runs `work` on a fresh database whose Album has two Editions, a CD and a
 * vinyl Release of the Standard one and a Release of the Deluxe one.
 */
async function withAlbum(work: (other: OtherTab) => Promise<void>) {
    const directory = mkdtempSync(join(process.cwd(), '.scratch', 'outdated-'));
    const previous = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    const config = createDatabaseConfig(directory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    try {
        await orm.migrator.up();
        const db = orm.em.getConnection();
        await db.execute(
            "insert into saved_albums (id, title, artist, credits) values (?, 'Album', 'Artist', '[]')",
            [id],
        );
        await db.execute(
            "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition'), (?, ?, 'named', 'Deluxe edition')",
            [standard, id, deluxe, id],
        );
        for (const [release, edition] of [
            [cd, standard],
            [vinyl, standard],
            [randomUUID(), deluxe],
        ])
            await db.execute(
                "insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, 'Album', '[]', ?)",
                [release, id, edition],
            );
        const all = (table: Table): Promise<Entry[]> =>
            db.execute(`select * from ${table} order by id`);
        await work({
            async add(table, { edition, release = null, format = null }) {
                const entryId = randomUUID();
                await db.execute(
                    `insert into ${table} (id, album_id, edition_id, release_id, ${table === 'copies' ? 'format' : 'formats'}) values (?, ?, ?, ?, ?)`,
                    [
                        entryId,
                        id,
                        edition,
                        release,
                        table === 'copies' ? format : '[]',
                    ],
                );
                return entryId;
            },
            remove: (table, entryId) =>
                db.execute(`delete from ${table} where id = ?`, [entryId]),
            move: (copyId, edition) =>
                db.execute('update copies set edition_id = ? where id = ?', [
                    edition,
                    copyId,
                ]),
            async moveToOtherAlbum(copyId, release) {
                const album = randomUUID();
                const edition = randomUUID();
                await db.execute(
                    "insert into saved_albums (id, title, artist, credits) values (?, 'Other', 'Artist', '[]')",
                    [album],
                );
                await db.execute(
                    "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition')",
                    [edition, album],
                );
                await db.execute(
                    'update catalog_releases set album_id = ?, edition_id = ? where id = ?',
                    [album, edition, release],
                );
                await db.execute(
                    'update copies set album_id = ?, edition_id = ? where id = ?',
                    [album, edition, copyId],
                );
            },
            saved: async () => ({
                copies: await all('copies'),
                wishlist_selections: await all('wishlist_selections'),
            }),
        });
    } finally {
        await orm.close();
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
}

const send = (method: 'PUT' | 'DELETE', body: object) =>
    (method === 'PUT' ? PUT : DELETE)(
        new Request('http://localhost', {
            method,
            body: JSON.stringify({ list: 'library', ...body }),
        }),
        { params: Promise.resolve({ id }) },
    );

/** Expects the request to be refused as outdated, with nothing written. */
async function refused(other: OtherTab, request: () => Promise<Response>) {
    const before = await other.saved();
    const response = await request();
    assert.equal(response.status, 409, await response.clone().text());
    const body = await response.json();
    assert.equal(body.code, 'selections-changed');
    assert.match(body.error, /Copies or wishes .* changed.*choose again/u);
    assert.deepEqual(await other.saved(), before);
}

const accepted = async (response: Response) =>
    assert.equal(response.status, 200, await response.clone().text());

const targets: [name: string, table: Table, target: Target][] = [
    ['a whole-Edition Copy', 'copies', { edition: standard, format: 'cd' }],
    ['an exact Copy', 'copies', { edition: standard, release: cd }],
    ['a whole-Edition wish', 'wishlist_selections', { edition: standard }],
    [
        'an exact wish',
        'wishlist_selections',
        { edition: standard, release: cd },
    ],
    ['an Album wish', 'wishlist_selections', { edition: null }],
];
for (const [name, table, target] of targets)
    test(`a save is refused after ${name} was added or removed elsewhere`, () =>
        withAlbum(async (other) => {
            const selections = [{ editionId: deluxe, formats: ['vinyl'] }];
            const before = await madeFrom(id);
            const entryId = await other.add(table, target);
            const allCopies = async () => ({
                selections,
                // Even a question about every Copy does not let it through.
                confirmedCopyIds: await copyIds(id),
            });
            await refused(other, async () =>
                send('PUT', { ...(await allCopies()), madeFrom: before }),
            );

            const after = await madeFrom(id);
            await other.remove(table, entryId);
            await refused(other, async () =>
                send('PUT', { ...(await allCopies()), madeFrom: after }),
            );

            // Made from what is saved, it goes through.
            await accepted(await send('PUT', { selections, madeFrom: before }));
            const { copies } = await other.saved();
            assert.deepEqual(
                copies.map(({ edition_id, format }) => [edition_id, format]),
                [[deluxe, 'vinyl']],
            );
        }));

test('removing the wish for a Release adds no Copy of it', () =>
    withAlbum(async (other) => {
        await other.add('wishlist_selections', {
            edition: standard,
            release: cd,
        });
        await accepted(
            await send('PUT', {
                madeFrom: await madeFrom(id),
                selections: [
                    {
                        editionId: standard,
                        formats: null,
                        removeWishReleaseIds: [cd],
                    },
                ],
            }),
        );
        assert.deepEqual(await other.saved(), {
            copies: [],
            wishlist_selections: [],
        });
    }));

test('a save removes no Copy that it does not name as confirmed', () =>
    withAlbum(async (other) => {
        const whole = await other.add('copies', {
            edition: standard,
            format: 'cd',
        });
        const exact = await other.add('copies', {
            edition: standard,
            release: vinyl,
        });
        const save = async (confirmedCopyIds: string[]) =>
            send('PUT', {
                madeFrom: await madeFrom(id),
                selections: [],
                removeReleaseIds: [vinyl],
                confirmedCopyIds,
            });
        for (const named of [[], [whole], [exact]])
            await refused(other, () => save(named));
        await accepted(await save([whole, exact]));
        assert.deepEqual((await other.saved()).copies, []);
    }));

for (const [where, scope] of [
    ['the Album', {}],
    ['an Edition', { editionId: standard }],
] as const)
    test(`removing ${where} from the Library removes only the confirmed Copies`, () =>
        withAlbum(async (other) => {
            const first = await other.add('copies', {
                edition: standard,
                format: 'cd',
            });
            const second = await other.add('copies', {
                edition: standard,
                release: vinyl,
            });
            const remove = (...confirmedCopyIds: string[]) =>
                send('DELETE', { ...scope, confirmedCopyIds });
            await refused(other, () => remove());
            await refused(other, () => remove(first));

            // One that is gone already does not stand in the way.
            await other.remove('copies', second);
            await accepted(await remove(first, second));
            assert.deepEqual((await other.saved()).copies, []);
        }));

test('removing an Edition is refused when a confirmed Copy is in another Edition now', () =>
    withAlbum(async (other) => {
        const copy = await other.add('copies', {
            edition: standard,
            format: 'cd',
        });
        await other.move(copy, deluxe);
        await refused(other, () =>
            send('DELETE', { editionId: standard, confirmedCopyIds: [copy] }),
        );
    }));

for (const [where, scope] of [
    ['the Album', {}],
    ['an Edition', { editionId: standard }],
] as const)
    test(`removing ${where} is refused when a confirmed Copy is in another Album now`, () =>
        withAlbum(async (other) => {
            const copy = await other.add('copies', {
                edition: standard,
                release: cd,
            });
            await other.moveToOtherAlbum(copy, cd);
            await refused(other, () =>
                send('DELETE', { ...scope, confirmedCopyIds: [copy] }),
            );
        }));

const tooMany = Array.from({ length: 501 }, () => randomUUID());
for (const [field, change] of [
    ['removeReleaseIds', { removeReleaseIds: tooMany, selections: [] }],
    [
        'releaseIds',
        {
            selections: [
                { editionId: standard, formats: null, releaseIds: tooMany },
            ],
        },
    ],
    [
        'removeWishReleaseIds',
        {
            selections: [
                {
                    editionId: standard,
                    formats: null,
                    removeWishReleaseIds: tooMany,
                },
            ],
        },
    ],
] as const)
    test(`more than 500 Releases in ${field} are refused in readable words`, () =>
        withAlbum(async () => {
            const response = await send('PUT', {
                madeFrom: await madeFrom(id),
                ...change,
            });
            assert.equal(response.status, 400);
            assert.equal(
                (await response.json()).error,
                'Choose at most 500 Releases at a time.',
            );
        }));
