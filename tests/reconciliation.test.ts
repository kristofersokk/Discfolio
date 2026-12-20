import assert from 'node:assert/strict';
import { test } from 'node:test';
import { register } from 'tsx/esm/api';

register();

const { reconcileCrossSourceReleaseCandidates, editionAssignmentsConflict } =
    await import('../src/library/reconciliation.ts');

test('a unique explicit catalog link wins over heuristic evidence', () => {
    const result = reconcileCrossSourceReleaseCandidates({
        albumId: '00000000-0000-4000-8000-000000000001',
        left: [
            {
                id: 'mb-release',
                albumId: '00000000-0000-4000-8000-000000000001',
                labels: ['Wrong Label'],
                catalogNumbers: ['OTHER'],
                countries: ['US'],
                dates: ['1999'],
                formats: ['vinyl'],
                barcodes: [],
            },
        ],
        right: [
            {
                id: '123',
                albumId: '00000000-0000-4000-8000-000000000001',
                labels: ['Example'],
                catalogNumbers: ['EX 001'],
                countries: ['DE'],
                dates: ['2001'],
                formats: ['cd'],
                barcodes: [],
            },
        ],
        explicitLinks: [
            {
                musicBrainzReleaseId: 'mb-release',
                discogsReleaseId: '123',
            },
        ],
    });

    assert.deepEqual(result.matches, [
        {
            leftId: 'mb-release',
            rightId: '123',
            reason: 'explicit',
        },
    ]);
    assert.deepEqual(result.ambiguous, []);
    assert.deepEqual(result.conflicts, []);
});

test('multiple or conflicting explicit links remain ambiguous', () => {
    const candidate = {
        albumId: '00000000-0000-4000-8000-000000000001',
        labels: ['Example'],
        catalogNumbers: ['EX 001'],
        countries: ['US'],
        dates: ['1999'],
        formats: ['vinyl'],
        barcodes: [],
    };
    const result = reconcileCrossSourceReleaseCandidates({
        albumId: candidate.albumId,
        left: [{ ...candidate, id: 'mb-release' }],
        right: [
            { ...candidate, id: '123' },
            { ...candidate, id: '456' },
        ],
        explicitLinks: [
            {
                musicBrainzReleaseId: 'mb-release',
                discogsReleaseId: '123',
            },
            {
                musicBrainzReleaseId: 'mb-release',
                discogsReleaseId: '456',
            },
        ],
    });

    assert.deepEqual(result.matches, []);
    assert.equal(result.ambiguous.length, 2);
});

test('a unique explicit link blocks heuristic fallback when its counterpart is unavailable', () => {
    const candidate = {
        albumId: '00000000-0000-4000-8000-000000000001',
        labels: ['Example Records'],
        catalogNumbers: ['EX 001'],
        countries: ['US'],
        dates: ['1999'],
        formats: ['vinyl'],
        barcodes: [],
    };
    const result = reconcileCrossSourceReleaseCandidates({
        albumId: candidate.albumId,
        left: [{ ...candidate, id: 'mb-release' }],
        right: [{ ...candidate, id: 'saved-discogs-release' }],
        explicitLinks: [
            {
                musicBrainzReleaseId: 'mb-release',
                discogsReleaseId: 'not-saved-discogs-release',
            },
        ],
    });

    assert.deepEqual(result.matches, []);
});

test('heuristic matching normalizes labels and accepts partial dates and multiple values', () => {
    const result = reconcileCrossSourceReleaseCandidates({
        albumId: '00000000-0000-4000-8000-000000000001',
        left: [
            {
                id: 'mb-release',
                albumId: '00000000-0000-4000-8000-000000000001',
                labels: ['  Example Records  '],
                catalogNumbers: ['EX-001'],
                countries: ['US', 'CA'],
                dates: ['1999-02'],
                formats: ['vinyl'],
                barcodes: ['111', '222'],
            },
        ],
        right: [
            {
                id: '123',
                albumId: '00000000-0000-4000-8000-000000000001',
                labels: ['example records'],
                catalogNumbers: ['EX 001'],
                countries: ['US'],
                dates: ['1999'],
                formats: ['vinyl', 'cd'],
                barcodes: ['222', '333'],
            },
        ],
    });

    assert.deepEqual(result.matches, [
        {
            leftId: 'mb-release',
            rightId: '123',
            reason: 'heuristic',
        },
    ]);
});

test('heuristic matching leaves conflicts and ambiguity separate', () => {
    const base = {
        albumId: '00000000-0000-4000-8000-000000000001',
        labels: ['Example'],
        catalogNumbers: ['EX 001'],
        dates: ['1999'],
        formats: ['vinyl'],
        barcodes: [],
    };
    const result = reconcileCrossSourceReleaseCandidates({
        albumId: base.albumId,
        left: [
            { ...base, id: 'mb-1', countries: ['US'] },
            { ...base, id: 'mb-2', countries: ['US'] },
        ],
        right: [
            { ...base, id: '123', countries: ['US'] },
            { ...base, id: '456', countries: ['US'] },
        ],
    });

    assert.deepEqual(result.matches, []);
    assert.equal(result.ambiguous.length, 4);

    const conflicting = reconcileCrossSourceReleaseCandidates({
        albumId: base.albumId,
        left: [{ ...base, id: 'mb-1', countries: ['US'] }],
        right: [{ ...base, id: '123', countries: ['DE'] }],
    });
    assert.deepEqual(conflicting.matches, []);
    assert.deepEqual(conflicting.ambiguous, []);
});

test('Edition conflicts preserve incompatible assignments and later evidence is unconfirmed', () => {
    assert.equal(
        editionAssignmentsConflict(
            { editionId: 'edition-a', standard: false },
            { editionId: 'edition-b', standard: false },
        ),
        true,
    );
    assert.equal(
        editionAssignmentsConflict(
            { editionId: null, standard: true },
            { editionId: 'edition-a', standard: false },
        ),
        true,
    );
    assert.equal(
        editionAssignmentsConflict(
            { editionId: undefined, standard: true },
            { editionId: undefined, standard: false },
        ),
        false,
    );
    assert.equal(
        editionAssignmentsConflict(
            { editionId: undefined, standard: false },
            { editionId: 'edition-a', standard: false },
        ),
        false,
    );
});

test('saved data reconciles in one transaction and preserves Copies, wishes, dates and identities', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { MikroORM } = await import('@mikro-orm/sqlite');
    const { createDatabaseConfig } = await import('../src/db/config.ts');
    const { reconcileSavedCrossSourceReleases } =
        await import('../src/library/reconciliation.ts');

    const directory = mkdtempSync(
        join(process.cwd(), '.scratch', 'reconcile-'),
    );
    const previous = process.env.DISCFOLIO_CONFIG_DIR;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    let orm: Awaited<ReturnType<typeof MikroORM.init>> | undefined;
    try {
        const config = createDatabaseConfig(directory);
        orm = await MikroORM.init({
            ...config,
            migrations: { ...config.migrations, snapshot: false },
        });
        await orm.migrator.up();
        const db = orm.em.getConnection();
        await db.execute(
            'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
            ['00000000-0000-4000-8000-000000000001', 'Album', 'Artist', '[]'],
        );
        await db.execute(
            'insert into catalog_releases (id, album_id, title, date, country, formats, uncertain, edition_id, standard, metadata_values, source_ids) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                '10000000-0000-4000-8000-000000000001',
                '00000000-0000-4000-8000-000000000001',
                'My correction',
                '1999',
                'US',
                '["vinyl"]',
                0,
                null,
                1,
                JSON.stringify({
                    title: { user: 'My correction', musicbrainz: 'Album' },
                    date: { musicbrainz: '1999' },
                    country: { musicbrainz: 'US' },
                    formats: { musicbrainz: ['vinyl'] },
                    notes: {
                        user: {
                            condition: 'NM',
                            tags: ['personal', 'keep'],
                        },
                    },
                }),
                JSON.stringify({ musicbrainz: 'mb-release' }),
            ],
        );
        await db.execute(
            'insert into catalog_releases (id, album_id, title, date, country, formats, uncertain, edition_id, standard, metadata_values, source_ids) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [
                '20000000-0000-4000-8000-000000000001',
                '00000000-0000-4000-8000-000000000001',
                'Discogs pressing',
                '1999-02',
                'DE',
                '["cd"]',
                1,
                null,
                0,
                JSON.stringify({
                    title: {
                        user: 'An older correction',
                        musicbrainz: 'An alternate catalog title',
                        discogs: 'Discogs pressing',
                    },
                    date: { discogs: '1999-02' },
                    country: { discogs: 'DE' },
                    formats: {
                        musicbrainz: ['cd', 'vinyl'],
                        discogs: ['cd'],
                    },
                    notes: {
                        user: {
                            condition: 'VG',
                            tags: ['keep', 'catalog'],
                        },
                    },
                }),
                JSON.stringify({ discogs: '123' }),
            ],
        );
        await db.execute(
            'insert into copies (id, album_id, release_id, format, date_added) values (?, ?, ?, ?, ?)',
            [
                '30000000-0000-4000-8000-000000000001',
                '00000000-0000-4000-8000-000000000001',
                '10000000-0000-4000-8000-000000000001',
                null,
                '2024-01-01',
            ],
        );
        await db.execute(
            'insert into copies (id, album_id, release_id, format, date_added) values (?, ?, ?, ?, ?)',
            [
                '30000000-0000-4000-8000-000000000002',
                '00000000-0000-4000-8000-000000000001',
                '20000000-0000-4000-8000-000000000001',
                null,
                '2024-02-02',
            ],
        );
        await db.execute(
            'insert into wishlist_selections (id, album_id, release_id, formats, date_added) values (?, ?, ?, ?, ?)',
            [
                '40000000-0000-4000-8000-000000000001',
                '00000000-0000-4000-8000-000000000001',
                '20000000-0000-4000-8000-000000000001',
                '["cd"]',
                '2024-03-03',
            ],
        );

        await reconcileSavedCrossSourceReleases(
            '00000000-0000-4000-8000-000000000001',
            [
                {
                    musicBrainzReleaseId: 'mb-release',
                    discogsReleaseId: '123',
                },
            ],
        );

        const releases = await db.execute(
            'select id, title, date, country, formats, uncertain, source_ids, metadata_values from catalog_releases',
        );
        assert.equal(releases.length, 1);
        assert.ok(releases[0]);
        assert.equal(releases[0].title, 'My correction');
        assert.equal(releases[0].date, '1999');
        assert.equal(releases[0].country, 'US');
        assert.deepEqual(JSON.parse(releases[0].formats), ['vinyl', 'cd']);
        assert.equal(releases[0].uncertain, 1);
        assert.deepEqual(JSON.parse(releases[0].source_ids), {
            musicbrainz: 'mb-release',
            discogs: '123',
        });
        assert.deepEqual(JSON.parse(releases[0].metadata_values), {
            title: {
                user: 'My correction',
                musicbrainz: 'Album',
                discogs: 'Discogs pressing',
            },
            date: { musicbrainz: '1999', discogs: '1999-02' },
            country: { musicbrainz: 'US', discogs: 'DE' },
            formats: {
                musicbrainz: ['vinyl', 'cd'],
                discogs: ['cd'],
            },
            notes: {
                user: {
                    condition: 'NM',
                    tags: ['personal', 'keep', 'catalog'],
                },
            },
            reconciliation: {
                'locally-inferred': {
                    state: 'confirmed',
                    reason: 'explicit',
                    leftId: 'mb-release',
                    rightId: '123',
                },
            },
        });
        assert.deepEqual(
            await db.execute(
                'select release_id, date_added, format from copies order by date_added',
            ),
            [
                {
                    release_id: '10000000-0000-4000-8000-000000000001',
                    date_added: '2024-01-01',
                    format: null,
                },
                {
                    release_id: '10000000-0000-4000-8000-000000000001',
                    date_added: '2024-02-02',
                    format: null,
                },
            ],
        );
        assert.deepEqual(
            await db.execute(
                'select release_id, date_added, formats from wishlist_selections',
            ),
            [
                {
                    release_id: '10000000-0000-4000-8000-000000000001',
                    date_added: '2024-03-03',
                    formats: '["cd"]',
                },
            ],
        );
    } finally {
        try {
            if (orm) await orm.close();
        } finally {
            if (previous === undefined) delete process.env.DISCFOLIO_CONFIG_DIR;
            else process.env.DISCFOLIO_CONFIG_DIR = previous;
            rmSync(directory, { recursive: true, force: true });
        }
    }
});
