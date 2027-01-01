import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '@/db/config';
import { GET, PATCH, PUT } from '@/app/api/albums/[id]/selections/route';
import { draftEditions } from './support/draft-editions.ts';
import {
    changeWish,
    unwishEdition,
    unwishRelease,
    wishForEdition,
    wishForRelease,
} from './support/wishes.ts';

const id = '00000000-0000-4000-8000-000000000001';
const standard = '00000000-0000-4000-8000-0000000000e1';
const deluxe = '00000000-0000-4000-8000-0000000000e2';
const cd = '00000000-0000-4000-8000-000000000011';
const vinyl = '00000000-0000-4000-8000-000000000012';
const digital = '00000000-0000-4000-8000-000000000013';
const unknownFormat = '00000000-0000-4000-8000-000000000014';
const context = { params: Promise.resolve({ id }) };

type Selections = {
    libraryReleaseIds: string[];
    wishlistReleaseIds: string[];
    editions: {
        id: string;
        libraryFormats: string[] | null;
        wishlistFormats: string[] | null;
    }[];
};
type Fulfilled = {
    copyIds: string[];
    wishes: { id: string; editionName: string | null; formats: string[] }[];
};
type Added = Selections & { fulfilled: Fulfilled | null };

/** Runs `work` on a fresh database with one Album, two Editions and four Releases. */
async function withAlbum(work: () => Promise<void>) {
    const directory = mkdtempSync(join(process.cwd(), '.scratch', 'row-'));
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
            'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
            [id, 'Album', 'Artist', '[]'],
        );
        await db.execute(
            "insert into editions (id, album_id, kind, name) values (?, ?, 'standard', 'Standard edition'), (?, ?, 'named', 'Deluxe edition')",
            [standard, id, deluxe, id],
        );
        for (const [releaseId, formats, editionId] of [
            [cd, '["cd"]', standard],
            [vinyl, '["vinyl"]', standard],
            [digital, '["digital"]', deluxe],
            [unknownFormat, '[]', standard],
        ]) {
            await db.execute(
                'insert into catalog_releases (id, album_id, title, formats, edition_id) values (?, ?, ?, ?, ?)',
                [releaseId, id, 'Album', formats, editionId],
            );
        }
        await work();
    } finally {
        await orm.close();
        if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previous;
        rmSync(directory, { recursive: true, force: true });
    }
}

function request(method: 'PATCH' | 'PUT', body: unknown) {
    return new Request('http://localhost', {
        method,
        body: JSON.stringify(body),
    });
}

const changeRow = (body: unknown) => PATCH(request('PATCH', body), context);

async function save(body: object): Promise<Added> {
    const response = await PUT(
        request('PUT', { draftEditions: await draftEditions(id), ...body }),
        context,
    );
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
}

/** Adds the exact Release to the Library as its row does. */
async function addRow(releaseId: string): Promise<Added> {
    const response = await changeRow({
        list: 'library',
        action: 'add',
        releaseId,
    });
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
}

const wishForAlbum = (formats: string[]) =>
    changeWish('PUT', id, { target: { type: 'album' }, formats });

/** The wishes that an added Copy fulfils, as the toast names them. */
const fulfilledWishes = ({ fulfilled }: Added) =>
    fulfilled?.wishes.map(({ editionName, formats }) => [
        editionName,
        ...formats,
    ]) ?? null;

/** Presses "Remove from Wishlist" in the toast of the added Copies. */
async function removeFulfilled({ fulfilled }: Added) {
    assert.ok(fulfilled);
    const { copyIds, wishes } = fulfilled;
    const response = await changeWish('DELETE', id, {
        fulfilled: { copyIds, wishIds: wishes.map((wish) => wish.id) },
    });
    assert.equal(response.status, 200, await response.clone().text());
    const { keptWishIds }: { keptWishIds: string[] } = await response.json();
    return keptWishIds;
}

/** The Album wish's Formats, then those of each Edition's wish. */
async function wishes() {
    const { albumWishFormats, editions } = (await (
        await GET(new Request('http://localhost'), context)
    ).json()) as Selections & { albumWishFormats: string[] | null };
    return [
        albumWishFormats,
        ...editions.map(({ wishlistFormats }) => wishlistFormats),
    ];
}

async function selections(): Promise<Selections> {
    return (await GET(new Request('http://localhost'), context)).json();
}

test('a row action from a stale view keeps the selections saved since', () =>
    withAlbum(async () => {
        // The row's view is loaded before another tab saves Edition-level
        // Copies and wishes; the row action must not replace them.
        const stale = await selections();
        assert.deepEqual(stale.libraryReleaseIds, []);
        await save({
            list: 'library',
            selections: [
                { editionId: standard, formats: ['cd', 'vinyl'] },
                { editionId: deluxe, formats: ['digital'] },
            ],
        });
        await wishForEdition(id, deluxe, ['vinyl']);
        await wishForRelease(id, vinyl);

        const added = await changeRow({
            list: 'library',
            action: 'add',
            releaseId: cd,
        });
        assert.equal(added.status, 200, await added.clone().text());

        const current = await selections();
        assert.deepEqual(current.libraryReleaseIds, [cd]);
        assert.deepEqual(current.wishlistReleaseIds, [vinyl]);
        assert.deepEqual(
            current.editions.map((edition) => [
                edition.id,
                edition.libraryFormats?.toSorted() ?? null,
                edition.wishlistFormats,
            ]),
            [
                [standard, ['cd', 'vinyl'], null],
                [deluxe, ['digital'], ['vinyl']],
            ],
        );
    }));

test('a row adds a wish for an exact Release once, and removes only that one', () =>
    withAlbum(async () => {
        await wishForEdition(id, deluxe, ['vinyl']);
        await wishForRelease(id, cd);
        const added = await wishForRelease(id, digital);
        assert.equal(added.status, 200);
        assert.deepEqual((await added.json()).wishlistReleaseIds.toSorted(), [
            cd,
            digital,
        ]);
        // Adding again is harmless.
        assert.equal((await wishForRelease(id, digital)).status, 200);
        assert.equal((await selections()).wishlistReleaseIds.length, 2);

        // Removing is not confirmed, and harmless when it is repeated.
        for (let press = 0; press < 2; press += 1) {
            const removed = await unwishRelease(id, digital);
            assert.equal(removed.status, 200);
            const left: Selections = await removed.json();
            assert.deepEqual(left.wishlistReleaseIds, [cd]);
            assert.deepEqual(
                left.editions.find((edition) => edition.id === deluxe)
                    ?.wishlistFormats,
                ['vinyl'],
            );
        }
    }));

test("removing the wish that is the Album's last entry needs no confirmation", () =>
    withAlbum(async () => {
        await wishForRelease(id, cd);
        const removed = await unwishRelease(id, cd);
        assert.equal(removed.status, 200);
        const { hasLibrary, hasWishlist } = await removed.json();
        assert.deepEqual([hasLibrary, hasWishlist], [false, false]);
    }));

test('adding an exact Release to the Library from its row removes its wish', () =>
    withAlbum(async () => {
        await wishForRelease(id, cd);
        const added = await changeRow({
            list: 'library',
            action: 'add',
            releaseId: cd,
        });
        const current = await added.json();
        assert.deepEqual(current.libraryReleaseIds, [cd]);
        assert.deepEqual(current.wishlistReleaseIds, []);
    }));

test('a Release in the Library, or not in the Album, cannot be wished for', () =>
    withAlbum(async () => {
        await changeRow({ list: 'library', action: 'add', releaseId: cd });
        const owned = await wishForRelease(id, cd);
        assert.equal(owned.status, 409);
        assert.match((await owned.json()).error, /already in your Library/iu);
        const unknown = await wishForRelease(id, standard);
        assert.equal(unknown.status, 409);
        assert.match((await unknown.json()).error, /not in this Album/iu);
        assert.deepEqual((await selections()).wishlistReleaseIds, []);
    }));

test('the Library requests refuse the Wishlist', () =>
    withAlbum(async () => {
        const list = 'wishlist';
        for (const response of [
            await changeRow({ list, action: 'add', releaseId: cd }),
            await PUT(
                request('PUT', {
                    list,
                    draftEditions: await draftEditions(id),
                    selections: [{ editionId: standard, formats: ['cd'] }],
                }),
                context,
            ),
        ])
            assert.equal(response.status, 400);
        const { hasLibrary, hasWishlist } = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.deepEqual([hasLibrary, hasWishlist], [false, false]);
    }));

test('adding a Release names the Album wish and the wish for its Edition that fit its Format', () =>
    withAlbum(async () => {
        await wishForAlbum([]);
        await wishForEdition(id, standard, ['digital', 'cd']);
        // Neither another Edition's wish nor a Release's is fulfilled.
        await wishForEdition(id, deluxe, []);
        await wishForRelease(id, vinyl);
        const before = await wishes();
        const added = await addRow(cd);
        assert.deepEqual(fulfilledWishes(added), [
            [null],
            ['Standard edition', 'cd', 'digital'],
        ]);
        // Nothing is removed without a press.
        assert.deepEqual(await wishes(), before);
        // Adding it again adds no Copy, so there is nothing to offer.
        assert.equal((await addRow(cd)).fulfilled, null);

        assert.deepEqual(await removeFulfilled(added), []);
        assert.deepEqual(await wishes(), [null, null, []]);
        assert.deepEqual((await selections()).wishlistReleaseIds, [vinyl]);
        // Pressing again, as after a lost answer, is harmless.
        assert.deepEqual(await removeFulfilled(added), []);
    }));

test('a wish for other Formats only is not fulfilled', () =>
    withAlbum(async () => {
        await wishForAlbum(['vinyl', 'cassette']);
        await wishForEdition(id, standard, ['digital']);
        assert.equal((await addRow(cd)).fulfilled, null);
    }));

test('a Release without a known Format fulfils only wishes for any Format', () =>
    withAlbum(async () => {
        await wishForAlbum(['cd', 'vinyl', 'digital', 'cassette']);
        await wishForEdition(id, standard, []);
        assert.deepEqual(fulfilledWishes(await addRow(unknownFormat)), [
            ['Standard edition'],
        ]);
    }));

test('a Library dialog save names the wishes that its new Copies fulfil together', () =>
    withAlbum(async () => {
        await save({
            list: 'library',
            selections: [{ editionId: standard, formats: ['vinyl'] }],
        });
        await wishForAlbum(['digital']);
        await wishForEdition(id, standard, ['vinyl']);
        await wishForEdition(id, deluxe, []);
        // The Copy on vinyl was there before.
        const selected = { editionId: standard, formats: ['vinyl', 'cd'] };
        assert.equal(
            (await save({ list: 'library', selections: [selected] })).fulfilled,
            null,
        );
        const added = await save({
            list: 'library',
            selections: [
                { ...selected, releaseIds: [vinyl] },
                { editionId: deluxe, formats: ['digital'] },
            ],
        });
        assert.deepEqual(fulfilledWishes(added), [
            [null, 'digital'],
            ['Standard edition', 'vinyl'],
            ['Deluxe edition'],
        ]);
        assert.deepEqual(await removeFulfilled(added), []);
        assert.deepEqual(await wishes(), [null, null, null]);
    }));

test('a wish that the Library dialog removes with its save is not offered again', () =>
    withAlbum(async () => {
        await wishForEdition(id, standard, []);
        const added = await save({
            list: 'library',
            selections: [
                { editionId: standard, formats: ['cd'], removeWish: true },
            ],
        });
        assert.equal(added.fulfilled, null);
        assert.deepEqual(await wishes(), [null, null, null]);
    }));

test('a wish changed since the Copy was added is removed only while the Copy fulfils it', () =>
    withAlbum(async () => {
        await wishForAlbum([]);
        await wishForEdition(id, standard, []);
        const added = await addRow(cd);
        const [albumWish] = added.fulfilled!.wishes;
        await wishForAlbum(['vinyl']);
        await wishForEdition(id, standard, ['cd']);
        assert.deepEqual(await removeFulfilled(added), [albumWish!.id]);
        assert.deepEqual(await wishes(), [['vinyl'], null, null]);
    }));

test('a wish added again since, and one the toast did not name, stay', () =>
    withAlbum(async () => {
        await wishForEdition(id, standard, []);
        const added = await addRow(cd);
        await unwishEdition(id, standard);
        await wishForEdition(id, standard, []);
        await wishForAlbum([]);
        assert.deepEqual(await removeFulfilled(added), []);
        assert.deepEqual(await wishes(), [[], [], null]);
    }));

test('the wishes stay when the Copy that fulfilled them is gone', () =>
    withAlbum(async () => {
        await wishForAlbum([]);
        const added = await addRow(cd);
        await save({
            list: 'library',
            removeReleaseIds: [cd],
            selections: [],
            confirmRemoval: true,
        });
        assert.deepEqual(
            await removeFulfilled(added),
            added.fulfilled!.wishes.map((wish) => wish.id),
        );
        assert.deepEqual(await wishes(), [[], null, null]);
    }));

test('a removal of fulfilled wishes that names no Copy or no wish is refused', () =>
    withAlbum(async () => {
        await wishForAlbum([]);
        const { copyIds, wishes: named } = (await addRow(cd)).fulfilled!;
        const wishIds = named.map((wish) => wish.id);
        for (const body of [
            { fulfilled: { copyIds: [], wishIds } },
            { fulfilled: { copyIds, wishIds: [] } },
            { fulfilled: { copyIds, wishIds }, target: { type: 'album' } },
        ])
            assert.equal((await changeWish('DELETE', id, body)).status, 400);
        assert.deepEqual(await wishes(), [[], null, null]);
    }));
