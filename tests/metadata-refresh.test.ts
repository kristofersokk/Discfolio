import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { MikroORM } from '@mikro-orm/sqlite';
import { AlbumEntity, CatalogReleaseEntity } from '../src/db/entities.ts';
import { createDatabaseConfig } from '../src/db/config.ts';
import {
    albumMetadataFields,
    metadataProvenance,
} from '../src/library/metadata.ts';
import { refreshSavedAlbum } from '../src/library/refresh.ts';
import {
    listCachedCatalogReleases,
    listNamedEditions,
} from '../src/library/editions.ts';

const id = '00000000-0000-4000-8000-000000000008';
const releaseId = '00000000-0000-4000-8000-000000000009';

test('MusicBrainz refresh stores new facts without replacing unknown legacy metadata', async () => {
    const directory = join(process.cwd(), '.scratch', 'metadata-refresh-test');
    mkdirSync(join(process.cwd(), '.scratch'), { recursive: true });
    rmSync(directory, { recursive: true, force: true });
    let responseTitle = 'Catalog title';
    let responseDate: string | null = '2004-01-01';
    let offline = false;
    const catalog = createServer((request, response) => {
        if (offline) {
            response.writeHead(500).end('{}');
            return;
        }
        response.setHeader('Content-Type', 'application/json');
        response.end(
            JSON.stringify({
                id,
                title: responseTitle,
                'primary-type': 'Album',
                ...(responseDate ? { 'first-release-date': responseDate } : {}),
                'artist-credit': [{ artist: { id, name: 'Catalog artist' } }],
            }),
        );
    });
    const previousDirectory = process.env.DISCFOLIO_CONFIG_DIR;
    const previousCatalog = process.env.DISCFOLIO_MUSICBRAINZ_URL;
    try {
        catalog.listen(0, '127.0.0.1');
        await once(catalog, 'listening');
        const address = catalog.address();
        assert.ok(address && typeof address !== 'string');
        process.env.DISCFOLIO_CONFIG_DIR = directory;
        process.env.DISCFOLIO_MUSICBRAINZ_URL = `http://127.0.0.1:${address.port}/`;

        const orm = await MikroORM.init({
            ...createDatabaseConfig(directory),
            migrations: {
                ...createDatabaseConfig(directory).migrations,
                snapshot: false,
            },
        });
        try {
            await orm.migrator.up({ to: '011-persist-artwork-independently' });
            await orm.em
                .getConnection()
                .execute(
                    'insert into saved_albums (id, title, artist, year, credits, catalog_formats) values (?, ?, ?, ?, ?, ?)',
                    [
                        id,
                        'Legacy corrected title',
                        'Legacy corrected artist',
                        '1997',
                        '[]',
                        '[]',
                    ],
                );
            await orm.em
                .getConnection()
                .execute(
                    'insert into catalog_releases (id, album_id, title, status, date, country, formats, uncertain, edition_id, standard) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [
                        releaseId,
                        id,
                        'Legacy release title',
                        null,
                        null,
                        null,
                        '[]',
                        1,
                        null,
                        0,
                    ],
                );
            await orm.migrator.up();
            const migratedAlbum = await orm.em
                .fork()
                .getRepository(AlbumEntity)
                .findOne({ id });
            assert.ok(migratedAlbum);
            assert.deepEqual(migratedAlbum.metadataValues.title, {
                unknown: 'Legacy corrected title',
            });
            assert.deepEqual(migratedAlbum.sourceIds, { musicbrainz: id });
            const release = await orm.em
                .fork()
                .getRepository(CatalogReleaseEntity)
                .findOne({ id: releaseId });
            assert.ok(release);
            assert.deepEqual(release.metadataValues.title, {
                unknown: 'Legacy release title',
            });
            assert.deepEqual(release.sourceIds, { musicbrainz: releaseId });
        } finally {
            await orm.close();
        }
        const cachedReleases = await listCachedCatalogReleases(id, 0);
        assert.deepEqual(cachedReleases.releases[0]?.metadataValues?.title, {
            unknown: 'Legacy release title',
        });
        assert.deepEqual(cachedReleases.releases[0]?.sourceIds, {
            musicbrainz: releaseId,
        });

        await refreshSavedAlbum(id);
        const readAlbum = async () => {
            const db = await MikroORM.init(createDatabaseConfig(directory));
            try {
                return await db.em.fork().getRepository(AlbumEntity).findOne({
                    id,
                });
            } finally {
                await db.close();
            }
        };
        let album = await readAlbum();
        assert.ok(album);
        assert.equal(album.title, 'Legacy corrected title');
        assert.equal(album.artist, 'Legacy corrected artist');
        assert.equal(album.year, '1997');
        assert.deepEqual(album.metadataValues.title, {
            unknown: 'Legacy corrected title',
            musicbrainz: 'Catalog title',
        });
        assert.deepEqual(album.sourceIds, { musicbrainz: id });
        const detail = await listNamedEditions(id);
        assert.deepEqual(detail.album?.metadataValues?.title, {
            unknown: 'Legacy corrected title',
            musicbrainz: 'Catalog title',
        });
        assert.equal(
            metadataProvenance(album.metadataValues, albumMetadataFields).title,
            'unknown',
        );

        responseTitle = 'Updated catalog title';
        responseDate = null;
        await refreshSavedAlbum(id);
        album = await readAlbum();
        assert.ok(album);
        assert.equal(album.title, 'Legacy corrected title');
        assert.deepEqual(album.metadataValues.title, {
            unknown: 'Legacy corrected title',
            musicbrainz: 'Updated catalog title',
        });
        assert.deepEqual(album.metadataValues.year, {
            unknown: '1997',
            musicbrainz: '2004',
        });

        offline = true;
        await assert.rejects(refreshSavedAlbum(id));
        const afterFailure = await readAlbum();
        assert.equal(afterFailure?.title, 'Legacy corrected title');
        assert.deepEqual(afterFailure?.metadataValues.title, {
            unknown: 'Legacy corrected title',
            musicbrainz: 'Updated catalog title',
        });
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
