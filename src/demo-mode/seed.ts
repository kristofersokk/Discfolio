import { MikroORM } from '@mikro-orm/sqlite';

type DbConfigModule = typeof import('@/db/config');
type DemoFixturesModule = typeof import('@/demo-mode/fixtures');

async function loadDbConfigModule(): Promise<DbConfigModule> {
    try {
        const configModulePath = '@/db/config.ts';
        return await import(configModulePath);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ERR_MODULE_NOT_FOUND')
            throw error;
        return await import('../db/config.ts');
    }
}

async function loadDemoFixturesModule(): Promise<DemoFixturesModule> {
    try {
        return await import('@/demo-mode/fixtures');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ERR_MODULE_NOT_FOUND')
            throw error;
        return await import('./fixtures.ts');
    }
}

const { createDatabaseConfig } = await loadDbConfigModule();
const { previewAlbums, previewReleases, previewWishlistAlbums } =
    await loadDemoFixturesModule();

function editionId(index: number) {
    return `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function copyId(index: number) {
    return `30000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function wishId(index: number) {
    return `40000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function sourceIds(album: (typeof previewAlbums)[number]) {
    const ids = { musicbrainz: album.id };
    if (album.artistId) Object.assign(ids, { artist: album.artistId });
    return JSON.stringify(ids);
}

function catalogFormats(formats: string[]) {
    const values = formats
        .map((format) => format.trim().toLowerCase())
        .flatMap((format) => {
            if (
                format.includes('vinyl') ||
                format === '12"' ||
                format === '10"' ||
                format === '7"'
            ) {
                return ['vinyl'] as const;
            }
            if (format === 'cd' || format.includes('blu-ray'))
                return ['cd'] as const;
            if (format.includes('digital')) return ['digital'] as const;
            if (format.includes('cassette')) return ['cassette'] as const;
            return [];
        });
    return JSON.stringify([...new Set(values)]);
}

export async function seedDemoDatabase(configDirectory: string) {
    const config = createDatabaseConfig(configDirectory);
    const orm = await MikroORM.init({
        ...config,
        migrations: { ...config.migrations, snapshot: false },
    });
    try {
        await orm.migrator.up();
        const db = orm.em.getConnection();
        const allAlbums = previewAlbums.concat(previewWishlistAlbums);
        for (const album of allAlbums) {
            const credits = JSON.stringify([
                {
                    id: album.artistId,
                    name: album.artistName,
                    joinPhrase: '',
                },
            ]);
            await db.execute(
                `insert into saved_albums
                    (id, title, artist, year, credits, catalog_formats, source_ids)
                 values (?, ?, ?, ?, ?, ?, ?)`,
                [
                    album.id,
                    album.title,
                    album.artistName,
                    album.firstReleaseDate
                        ? album.firstReleaseDate.slice(0, 4)
                        : null,
                    credits,
                    JSON.stringify([]),
                    sourceIds(album),
                ],
            );
        }

        for (const release of previewReleases) {
            await db.execute(
                `insert into catalog_releases
                    (id, album_id, title, status, date, country, formats, uncertain, standard)
                 values (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
                [
                    release.id,
                    release.albumId,
                    release.title,
                    release.status,
                    release.date,
                    release.country,
                    catalogFormats(release.formats),
                    release.status === 'Official' ? 0 : 1,
                ],
            );
        }

        for (const [index, album] of previewAlbums.entries()) {
            await db.execute(
                `insert into editions
                    (id, album_id, name, normalized_name, is_standard)
                 values (?, ?, null, '', 1)`,
                [editionId(index), album.id],
            );
            await db.execute(
                `insert into release_discovery
                    (album_id, completed_at, token, next_offset, incomplete)
                 values (?, ?, null, null, 0)`,
                [album.id, new Date().toISOString()],
            );
            await db.execute(
                `insert into copies
                    (id, album_id, edition_id, release_id, format)
                 values (?, ?, ?, ?, ?)`,
                [
                    copyId(index),
                    album.id,
                    editionId(index),
                    album.libraryReleaseId,
                    album.libraryReleaseId ? null : album.ownedFormat,
                ],
            );
        }

        for (const [index, album] of previewWishlistAlbums.entries()) {
            await db.execute(
                `insert into editions
                    (id, album_id, name, normalized_name, is_standard)
                 values (?, ?, null, '', 1)`,
                [editionId(100 + index), album.id],
            );
            await db.execute(
                `insert into wishlist_selections
                    (id, album_id, edition_id, release_id, formats)
                 values (?, ?, ?, ?, ?)`,
                [
                    wishId(index),
                    album.id,
                    editionId(100 + index),
                    album.wishlistReleaseId,
                    JSON.stringify(
                        album.wishlistReleaseId ? [] : album.wishlistFormats,
                    ),
                ],
            );
        }
    } finally {
        await orm.close();
    }
}
