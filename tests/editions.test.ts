import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { Migration001CreateLibrary } from '../migrations/001-create-library.ts';
import { Migration002CreateWishlist } from '../migrations/002-create-wishlist.ts';
import { Migration003CreateNamedEditions } from '../migrations/003-create-named-editions.ts';
import { Migration004AddFormatEvidence } from '../migrations/004-add-format-evidence.ts';
import { Migration005CatalogReleases } from '../migrations/005-catalog-releases.ts';
import { Migration006CacheArtwork } from '../migrations/006-cache-artwork.ts';
import { Migration007SaveAlbumEligibility } from '../migrations/007-save-album-eligibility.ts';
import { Migration008BindRefreshProgress } from '../migrations/008-bind-refresh-progress.ts';
import { Migration009CreateEditionCollectionModel } from '../migrations/009-create-edition-collection-model.ts';
import { Migration010ReleaseDiscoveryFreshness } from '../migrations/010-release-discovery-freshness.ts';
import { Migration011PersistArtworkIndependently } from '../migrations/011-persist-artwork-independently.ts';
import { Migration012PreserveMetadataProvenance } from '../migrations/012-preserve-metadata-provenance.ts';
import { Migration013CollectionEntryDates } from '../migrations/013-collection-entry-dates.ts';
import { GET, POST } from '../src/app/api/albums/[id]/editions/route.ts';
import { PUT as updateLibrary } from '../src/app/api/library/[id]/route.ts';
import { createDatabaseConfig } from '../src/db/config.ts';

const id = '00000000-0000-0000-0000-000000000001';
const context = { params: Promise.resolve({ id }) };

function change(body: unknown) {
    return POST(
        new Request(`http://localhost/api/albums/${id}/editions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        }),
        context,
    );
}

test('named editions can be saved without a release and names cannot conflict', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discfolio-editions-'));
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    const catalog = createServer((_request, response) => {
        response.setHeader('Content-Type', 'application/json');
        response.end(
            JSON.stringify({
                id,
                title: 'Kid A',
                'primary-type': 'Album',
                'artist-credit': [{ artist: { name: 'Radiohead' } }],
            }),
        );
    });
    catalog.listen(0, '127.0.0.1');
    await once(catalog, 'listening');
    const address = catalog.address();
    assert.ok(address && typeof address !== 'string');
    process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;
    process.env.DISCFOLIO_CONFIG_DIR = directory;
    try {
        const orm = await MikroORM.init({
            ...createDatabaseConfig(directory),
            migrations: {
                snapshot: false,
                migrationsList: [
                    {
                        name: '001-create-library',
                        class: Migration001CreateLibrary,
                    },
                    {
                        name: '002-create-wishlist',
                        class: Migration002CreateWishlist,
                    },
                    {
                        name: '003-create-named-editions',
                        class: Migration003CreateNamedEditions,
                    },
                    {
                        name: '004-add-format-evidence',
                        class: Migration004AddFormatEvidence,
                    },
                    {
                        name: '005-catalog-releases',
                        class: Migration005CatalogReleases,
                    },
                    {
                        name: '006-cache-artwork',
                        class: Migration006CacheArtwork,
                    },
                    {
                        name: '007-save-album-eligibility',
                        class: Migration007SaveAlbumEligibility,
                    },
                    {
                        name: '008-bind-refresh-progress',
                        class: Migration008BindRefreshProgress,
                    },
                    {
                        name: '009-create-edition-collection-model',
                        class: Migration009CreateEditionCollectionModel,
                    },
                    {
                        name: '010-release-discovery-freshness',
                        class: Migration010ReleaseDiscoveryFreshness,
                    },
                    {
                        name: '011-persist-artwork-independently',
                        class: Migration011PersistArtworkIndependently,
                    },
                    {
                        name: '012-preserve-metadata-provenance',
                        class: Migration012PreserveMetadataProvenance,
                    },
                    {
                        name: '013-collection-entry-dates',
                        class: Migration013CollectionEntryDates,
                    },
                ],
            },
        });
        try {
            await orm.migrator.up({ to: '002-create-wishlist' });
            await orm.em
                .getConnection()
                .execute(
                    'insert into saved_albums (id, title, artist, credits) values (?, ?, ?, ?)',
                    [id, 'Kid A', 'Radiohead', '[]'],
                );
            await orm.em
                .getConnection()
                .execute(
                    'insert into standard_editions (album_id, formats) values (?, ?)',
                    [id, '["cd"]'],
                );
            await orm.migrator.up({ to: '003-create-named-editions' });
            await orm.em
                .getConnection()
                .execute(
                    'insert into named_editions (id, album_id, name, normalized_name, library_formats, wishlist_formats) values (?, ?, ?, ?, ?, ?)',
                    [
                        '00000000-0000-0000-0000-000000000099',
                        id,
                        'Legacy',
                        'legacy',
                        null,
                        null,
                    ],
                );
            await orm.migrator.up();
            await orm.em
                .getConnection()
                .execute(
                    'insert into catalog_releases (id, album_id, title, status, date, country, formats, uncertain, edition_id, standard) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [
                        '00000000-0000-4000-8000-000000000098',
                        id,
                        'Kid A Deluxe',
                        'Official',
                        '2000-10-02',
                        'GB',
                        '["cd","vinyl"]',
                        0,
                        null,
                        0,
                    ],
                );
        } finally {
            await orm.close();
        }

        const created = await change({
            action: 'create',
            name: ' Deluxe ',
            list: 'wishlist',
            formats: [],
        });
        assert.equal(created.status, 200);
        const result = await created.json();
        assert.equal(result.name, 'Deluxe');
        assert.deepEqual(result.wishlistFormats, []);
        const releaseId = '00000000-0000-4000-8000-000000000098';
        const namedAssignment = await change({
            action: 'assign-release',
            releaseId,
            editionId: result.id,
            standard: false,
        });
        const namedAssignmentBody = await namedAssignment.json();
        assert.equal(
            namedAssignment.status,
            200,
            JSON.stringify(namedAssignmentBody),
        );
        assert.equal(namedAssignmentBody.editionId, result.id);
        const standardAssignment = await change({
            action: 'assign-release',
            releaseId,
            editionId: null,
            standard: true,
        });
        assert.equal(standardAssignment.status, 200);
        assert.equal((await standardAssignment.json()).standard, true);
        const loaded = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.equal('userFormats' in loaded, false);
        assert.deepEqual(
            loaded.editions.find(
                (item: { id: string }) => item.id === result.id,
            ).wishlistFormats,
            [],
        );
        assert.equal(
            (
                await change({
                    action: 'evidence',
                    id: result.id,
                    formats: ['sacd'],
                })
            ).status,
            400,
        );
        assert.equal(
            (
                await change({
                    action: 'create',
                    name: 'deluxe',
                    list: 'library',
                    formats: ['cd'],
                })
            ).status,
            409,
        );
        const greek = await change({
            action: 'create',
            name: 'ΟΣ',
            list: 'wishlist',
            formats: [],
        });
        assert.equal(greek.status, 200);
        const greekEdition = await greek.json();
        assert.equal(
            (await change({ action: 'rename', id: result.id, name: 'οσ' }))
                .status,
            409,
        );
        assert.equal(
            (
                await change({
                    action: 'create',
                    name: 'οσ',
                    list: 'wishlist',
                    formats: [],
                })
            ).status,
            409,
        );
        assert.equal(
            (
                await change({
                    action: 'remove',
                    id: greekEdition.id,
                    list: 'wishlist',
                })
            ).status,
            200,
        );
        for (const name of ['I', 'ı']) {
            const distinct = await change({
                action: 'create',
                name,
                list: 'wishlist',
                formats: [],
            });
            assert.equal(distinct.status, 200);
            const item = await distinct.json();
            assert.equal(
                (
                    await change({
                        action: 'remove',
                        id: item.id,
                        list: 'wishlist',
                    })
                ).status,
                200,
            );
        }
        const street = await change({
            action: 'create',
            name: 'Straße',
            list: 'wishlist',
            formats: [],
        });
        assert.equal(street.status, 200);
        const streetEdition = await street.json();
        assert.equal(
            (
                await change({
                    action: 'create',
                    name: 'STRASSE',
                    list: 'wishlist',
                    formats: [],
                })
            ).status,
            409,
        );
        assert.equal(
            (
                await change({
                    action: 'remove',
                    id: streetEdition.id,
                    list: 'wishlist',
                })
            ).status,
            200,
        );
        const response = await GET(new Request('http://localhost'), context);
        assert.equal(response.status, 200);
        assert.deepEqual(
            (await response.json()).editions
                .filter(
                    (item: { wishlistFormats: unknown }) =>
                        item.wishlistFormats !== null,
                )
                .map((item: { name: string }) => item.name),
            ['Deluxe'],
        );
        assert.equal(
            (
                await change({
                    action: 'save',
                    id: result.id,
                    list: 'library',
                    formats: ['vinyl'],
                })
            ).status,
            200,
        );
        assert.equal(
            (
                await change({
                    action: 'create',
                    name: 'Anniversary',
                    list: 'wishlist',
                    formats: ['cd'],
                })
            ).status,
            200,
        );
        assert.equal(
            (
                await change({
                    action: 'rename',
                    id: result.id,
                    name: ' anniversary ',
                })
            ).status,
            409,
        );
        assert.equal(
            (
                await change({
                    action: 'rename',
                    id: result.id,
                    name: ' Remastered ',
                })
            ).status,
            200,
        );
        const editions = (
            await (await GET(new Request('http://localhost'), context)).json()
        ).editions;
        const renamed = editions.find(
            (item: { id: string }) => item.id === result.id,
        );
        assert.equal(renamed.name, 'Remastered');
        assert.deepEqual(renamed.libraryFormats, ['vinyl']);
        assert.deepEqual(renamed.wishlistFormats, []);
        assert.equal(
            (
                await change({
                    action: 'save',
                    id: result.id,
                    list: 'library',
                    formats: [],
                })
            ).status,
            200,
        );
        assert.equal(
            (
                await change({
                    action: 'remove',
                    id: result.id,
                    list: 'wishlist',
                })
            ).status,
            200,
        );
        assert.ok(
            (
                await (
                    await GET(new Request('http://localhost'), context)
                ).json()
            ).editions.some(
                (item: { id: string; name: string }) =>
                    item.id === result.id && item.name === 'Remastered',
            ),
        );
        const refreshed = await (
            await GET(new Request('http://localhost'), context)
        ).json();
        assert.equal('userFormats' in refreshed, false);
        const standardRemoval = await updateLibrary(
            new Request('http://localhost', {
                method: 'PUT',
                body: JSON.stringify({ mode: 'replace', formats: [] }),
            }),
            context,
        );
        assert.equal(standardRemoval.status, 200);
        const anniversary = editions.find(
            (item: { name: string }) => item.name === 'Anniversary',
        );
        assert.equal(
            (
                await change({
                    action: 'remove',
                    id: anniversary.id,
                    list: 'wishlist',
                })
            ).status,
            409,
        );
        assert.equal(
            (
                await change({
                    action: 'remove',
                    id: anniversary.id,
                    list: 'wishlist',
                    confirmRemoval: true,
                })
            ).status,
            200,
        );
        assert.deepEqual(
            await (await GET(new Request('http://localhost'), context)).json(),
            { album: null, editions: [] },
        );
        assert.equal(
            (await change({ action: 'evidence', id: null, formats: ['cd'] }))
                .status,
            400,
        );
        const recreated = await change({
            action: 'create',
            name: 'Bonus',
            list: 'wishlist',
            formats: [],
        });
        const bonus = await recreated.json();
        assert.equal(recreated.status, 200, JSON.stringify(bonus));
        assert.equal(
            (
                await change({
                    action: 'save',
                    id: bonus.id,
                    list: 'library',
                    formats: ['cd'],
                })
            ).status,
            200,
        );
        assert.equal(
            (
                await change({
                    action: 'remove',
                    id: bonus.id,
                    list: 'wishlist',
                })
            ).status,
            200,
        );
        assert.equal(
            (
                await change({
                    action: 'save',
                    id: bonus.id,
                    list: 'library',
                    formats: [],
                })
            ).status,
            409,
        );
        assert.equal(
            (
                await change({
                    action: 'save',
                    id: bonus.id,
                    list: 'library',
                    formats: [],
                    confirmRemoval: true,
                })
            ).status,
            200,
        );
    } finally {
        if (previousDirectory === undefined)
            delete process.env.DISCFOLIO_CONFIG_DIR;
        else process.env.DISCFOLIO_CONFIG_DIR = previousDirectory;
        if (previousCatalog === undefined)
            delete process.env.DISCFOLIO_MUSICBRAINZ_URL;
        else process.env.DISCFOLIO_MUSICBRAINZ_URL = previousCatalog;
        await new Promise<void>((resolve, reject) =>
            catalog.close((error) => (error ? reject(error) : resolve())),
        );
        rmSync(directory, { recursive: true, force: true });
    }
});
