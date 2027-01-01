import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { unlistedRelease, unlistedWishedRelease } from '@/demo-mode/fixtures';
import { seedDemoDatabase } from '@/demo-mode/seed';

// Albums whose demo Releases carry real MusicBrainz tracklists.
const fullCircle = 'e6c09cdc-f128-4c56-a00e-a1a1872947fb';
const noJacketRequired = '86b4651b-a6ea-3ac2-ba99-dcac079938d2';
const ten = '3d22d747-fada-49f5-b649-ca1901beb3f2';
const gimmeSomeTruth = '565bc302-648b-4f0e-a866-1794d6fa2211';
const portOfMorrow = '0197ed2f-6365-498c-944e-df2c3120d885';
const utgard = 'c3975843-f064-4778-b341-cce2bad5c4be';

type EditionsResponse = {
    editions: {
        id: string;
        kind: string;
        name: string;
        formats: string[];
        releaseIds: string[];
        movedReleaseIds: string[];
    }[];
};

let directory = '';
let previousDirectory: string | undefined;

before(async () => {
    directory = mkdtempSync(join(tmpdir(), 'discfolio-demo-editions-'));
    const configDirectory = join(directory, 'config');
    await seedDemoDatabase(configDirectory);
    previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = configDirectory;
});

after(() => {
    if (previousDirectory === undefined)
        delete process.env.DISCFOLIO_CONFIG_DIR;
    else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
    rmSync(directory, { recursive: true, force: true });
});

async function editionsOf(albumId: string) {
    const { GET } = await import('@/app/api/albums/[id]/editions/route');
    const response = await GET(
        new Request(`http://localhost/api/albums/${albumId}/editions`),
        { params: Promise.resolve({ id: albumId }) },
    );
    assert.equal(response.status, 200);
    const body: EditionsResponse = await response.json();
    return body.editions;
}

function summary(editions: EditionsResponse['editions']) {
    return editions.map(({ name, formats, releaseIds }) => ({
        name,
        formats,
        releases: releaseIds.length,
    }));
}

test('Full Circle shows a Standard, a Deluxe and an Unknown edition', async () => {
    assert.deepEqual(summary(await editionsOf(fullCircle)), [
        { name: 'Standard edition', formats: ['cd'], releases: 1 },
        { name: 'Deluxe edition', formats: ['digital'], releases: 1 },
        { name: 'Unknown edition', formats: ['digital'], releases: 1 },
    ]);
});

test('No Jacket Required shows its vinyl, its CD with a bonus track and its deluxe reissue', async () => {
    assert.deepEqual(summary(await editionsOf(noJacketRequired)), [
        { name: 'Standard edition', formats: ['vinyl'], releases: 4 },
        { name: 'Deluxe edition', formats: ['cd', 'digital'], releases: 2 },
        {
            name: 'Expanded edition (+1 track)',
            formats: ['cd', 'digital'],
            releases: 3,
        },
    ]);
});

test('Ten tells apart its two deluxe editions by track count', async () => {
    assert.deepEqual(summary(await editionsOf(ten)), [
        { name: 'Standard edition', formats: ['cd'], releases: 1 },
        { name: 'Deluxe edition (28 tracks)', formats: ['cd'], releases: 1 },
        { name: 'Deluxe edition (32 tracks)', formats: ['cd'], releases: 1 },
    ]);
});

test('Port of Morrow tells apart its two Expanded editions by an extra Disc and by Format', async () => {
    assert.deepEqual(summary(await editionsOf(portOfMorrow)), [
        { name: 'Standard edition', formats: ['cd'], releases: 1 },
        {
            name: 'Expanded edition (+4 tracks, Acoustic EP)',
            formats: ['cd'],
            releases: 1,
        },
        {
            name: 'Expanded edition (+4 tracks, Digital)',
            formats: ['digital'],
            releases: 1,
        },
    ]);
});

test('Utgard shows one Standard edition across its Formats', async () => {
    assert.deepEqual(summary(await editionsOf(utgard)), [
        {
            name: 'Standard edition',
            formats: ['vinyl', 'cd', 'digital'],
            releases: 3,
        },
    ]);
});

type SelectionsResponse = {
    editions: {
        name: string;
        libraryCount: number;
        wishlistCount: number;
        movedReleases: {
            copies: number;
            wishes: number;
            album: { id: string };
        }[];
    }[];
};

async function selectionsOf(albumId: string) {
    const { GET } = await import('@/app/api/albums/[id]/selections/route');
    const response = await GET(
        new Request(`http://localhost/api/albums/${albumId}/selections`),
        { params: Promise.resolve({ id: albumId }) },
    );
    assert.equal(response.status, 200);
    const body: SelectionsResponse = await response.json();
    return body.editions;
}

async function collectedEditions(albumId: string) {
    return (await selectionsOf(albumId))
        .filter(
            ({ libraryCount, wishlistCount }) => libraryCount + wishlistCount,
        )
        .map(({ name, libraryCount, wishlistCount }) => ({
            name,
            libraryCount,
            wishlistCount,
        }));
}

test('demo Copies and wishes sit in derived Editions, not only Standard ones', async () => {
    assert.deepEqual(await collectedEditions(noJacketRequired), [
        {
            name: 'Expanded edition (+1 track)',
            libraryCount: 1,
            wishlistCount: 0,
        },
    ]);
    assert.deepEqual(await collectedEditions(fullCircle), [
        { name: 'Standard edition', libraryCount: 1, wishlistCount: 0 },
    ]);
    assert.deepEqual(await collectedEditions(utgard), [
        { name: 'Standard edition', libraryCount: 1, wishlistCount: 0 },
    ]);
    assert.deepEqual(await collectedEditions(ten), [
        { name: 'Standard edition', libraryCount: 0, wishlistCount: 1 },
        {
            name: 'Deluxe edition (28 tracks)',
            libraryCount: 0,
            wishlistCount: 2,
        },
    ]);
});

for (const [title, release, entry, editionName, stillListed] of [
    [
        'McCartney III has a Copy',
        unlistedRelease,
        { copies: 1, wishes: 0 },
        'Standard edition',
        0,
    ],
    [
        'Ten has a wish',
        unlistedWishedRelease,
        { copies: 0, wishes: 1 },
        'Deluxe edition (28 tracks)',
        1,
    ],
] as const)
    test(`${title} for a Release that another demo Album lists now`, async () => {
        assert.deepEqual(
            (await selectionsOf(release.albumId)).flatMap(
                ({ name, movedReleases }) =>
                    movedReleases.length ? [[name, movedReleases]] : [],
            ),
            [[editionName, [{ ...entry, album: release.movedTo }]]],
        );
        const edition = (await editionsOf(release.albumId)).find(
            ({ name }) => name === editionName,
        );
        assert.equal(edition?.releaseIds.length, stillListed);
        const [moved] = await editionsOf(release.movedTo.id);
        assert.deepEqual(moved?.releaseIds, [release.id]);
    });

test('Gimme Some Truth. has a Release that the collector moved to an Edition they made', async () => {
    assert.deepEqual(
        (await editionsOf(gimmeSomeTruth)).map(
            ({ kind, name, releaseIds, movedReleaseIds }) => ({
                kind,
                name,
                releases: releaseIds.length,
                moved: movedReleaseIds.length,
            }),
        ),
        [
            {
                kind: 'collector',
                name: 'Deluxe edition with Blu-ray',
                releases: 1,
                moved: 1,
            },
            { kind: 'unknown', name: 'Unknown edition', releases: 1, moved: 0 },
        ],
    );
});
