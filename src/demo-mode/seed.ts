import { MikroORM, type Options } from '@mikro-orm/sqlite';
import { createDatabaseConfig, getDatabasePath } from '@/db/config';
import {
    applyPendingMigrations,
    backupMadeMessage,
    isNewDatabase,
    reportMigrationFailure,
} from '@/db/startup-migration';
import {
    releaseIdentification,
    tracklistDetails,
} from '@/catalog/musicbrainz-releases';
import { AlbumEntity } from '@/db/entities';
import { queueWrite } from '@/db/write-queue';
import { deriveEditions } from '@/library/edition-derivation';
import { unknownEditionName } from '@/library/schemas';
import {
    albumWishAlbum,
    everyLevelWishes,
    movedRelease,
    previewAlbums,
    previewReleaseIdentification,
    previewReleaseMedia,
    previewReleases,
    previewWishlistAlbums,
    unlistedRelease,
    unlistedWishedRelease,
} from '@/demo-mode/fixtures';

function editionId(index: number) {
    return `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function copyId(index: number) {
    return `30000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function wishId(index: number) {
    return `40000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function sourceIds(id: string) {
    return JSON.stringify({ musicbrainz: id });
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

/** Tables whose rows are the user's collection: saved Albums, Copies and
 * Wishlist selections. */
const collectionTables = ['saved_albums', 'copies', 'wishlist_selections'];

export class DatabaseHoldsCollectionDataError extends Error {
    readonly databasePath: string;

    constructor(databasePath: string) {
        super(
            `${databasePath} already holds collection data, so the demo collection was not added. Run npm run db:destroy to empty it first.`,
        );
        this.name = 'DatabaseHoldsCollectionDataError';
        this.databasePath = databasePath;
    }
}

async function holdsCollectionData(configDirectory: string) {
    if (isNewDatabase(getDatabasePath(configDirectory))) return false;
    const orm = await MikroORM.init(createDatabaseConfig(configDirectory));
    try {
        const rows = await orm.em
            .getConnection()
            .execute<{ found: number }[]>(
                `select ${collectionTables.map((name) => `exists (select 1 from \`${name}\`)`).join(' or ')} as found`,
            );
        return Boolean(Number(rows[0]?.found));
    } finally {
        await orm.close();
    }
}

export type SeedDemoDatabaseOptions = {
    /** Overrides merged into the configured migration options, for tests. */
    migrations?: Options['migrations'];
};

/**
 * Fills the database in the configuration directory with the demo
 * collection. The database is created and migrated through the startup
 * migration path first. A database that already holds collection data is
 * refused with `DatabaseHoldsCollectionDataError` before anything, migrations
 * included, touches it. The summary carries the path of any backup the
 * migration made.
 */
export async function seedDemoDatabase(
    configDirectory: string,
    { migrations }: SeedDemoDatabaseOptions = {},
) {
    if (await holdsCollectionData(configDirectory))
        throw new DatabaseHoldsCollectionDataError(
            getDatabasePath(configDirectory),
        );
    const { backupPath } = await applyPendingMigrations({
        configDirectory,
        migrations,
    });
    const orm = await MikroORM.init(createDatabaseConfig(configDirectory));
    try {
        // One transaction, so a failing insert leaves no partial collection.
        await queueWrite(orm, async (em) => {
            const run = (sql: string, params: unknown[]) =>
                em.execute(sql, params, 'run');
            /**
             * The derived Edition of the Release, or else the Album's
             * Standard edition, or else its Unknown edition.
             */
            const editionFor = async (
                albumId: string,
                releaseId: string | null,
                fallbackId: string,
            ) => {
                const [found] = await em.execute<{ id: string }[]>(
                    releaseId
                        ? 'select edition_id as id from catalog_releases where id = ?'
                        : "select id from editions where album_id = ? order by kind = 'standard' desc, id limit 1",
                    [releaseId ?? albumId],
                );
                if (found?.id) return found.id;
                await run(
                    `insert into editions (id, album_id, kind, name) values (?, ?, 'unknown', ?)`,
                    [fallbackId, albumId, unknownEditionName],
                );
                return fallbackId;
            };
            const allAlbums = previewAlbums.concat(previewWishlistAlbums);
            for (const album of allAlbums) {
                const credits = JSON.stringify([
                    {
                        id: album.artistId,
                        name: album.artistName,
                        joinPhrase: '',
                    },
                ]);
                await run(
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
                        sourceIds(album.id),
                    ],
                );
            }

            for (const release of previewReleases) {
                const tracklist = tracklistDetails(
                    previewReleaseMedia(release),
                );
                const identification = releaseIdentification(
                    previewReleaseIdentification(release),
                );
                await run(
                    `insert into catalog_releases
                    (id, album_id, title, status, date, country, formats, uncertain, source_ids, discs, track_count, tracklist_fingerprint, packaging, disambiguation, barcode, labels, release_events, quality)
                 values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        release.id,
                        release.albumId,
                        release.title,
                        release.status,
                        release.date,
                        release.country,
                        catalogFormats(release.formats),
                        release.status === 'Official' ? 0 : 1,
                        sourceIds(release.id),
                        tracklist.discs && JSON.stringify(tracklist.discs),
                        tracklist.trackCount,
                        tracklist.tracklistFingerprint &&
                            JSON.stringify(tracklist.tracklistFingerprint),
                        identification.packaging,
                        identification.disambiguation,
                        identification.barcode,
                        identification.labels &&
                            JSON.stringify(identification.labels),
                        identification.releaseEvents &&
                            JSON.stringify(identification.releaseEvents),
                        identification.quality,
                    ],
                );
            }

            // Listed until their Copy or wish is saved, so that they get an
            // Edition.
            const unlistedReleases = [unlistedRelease, unlistedWishedRelease];
            for (const release of unlistedReleases)
                await run(
                    `insert into catalog_releases
                    (id, album_id, title, status, date, formats, uncertain, source_ids, track_count, tracklist_fingerprint)
                 values (?, ?, ?, 'Official', ?, '["cd"]', 0, ?, ?, ?)`,
                    [
                        release.id,
                        release.albumId,
                        release.title,
                        release.date,
                        sourceIds(release.id),
                        release.recordings.length,
                        JSON.stringify(release.recordings),
                    ],
                );

            const derive = async (albumId: string) =>
                deriveEditions(
                    em,
                    await em.findOneOrFail(AlbumEntity, { id: albumId }),
                );
            for (const album of allAlbums) await derive(album.id);

            for (const [index, album] of previewAlbums.entries()) {
                await run(
                    `insert into release_discovery
                    (album_id, completed_at, token, next_offset, incomplete)
                 values (?, ?, null, null, 0)`,
                    [album.id, new Date().toISOString()],
                );
                await run(
                    `insert into copies
                    (id, album_id, edition_id, release_id, format)
                 values (?, ?, ?, ?, ?)`,
                    [
                        copyId(index),
                        album.id,
                        await editionFor(
                            album.id,
                            album.libraryReleaseId,
                            editionId(index),
                        ),
                        album.libraryReleaseId,
                        album.libraryReleaseId ? null : album.ownedFormat,
                    ],
                );
            }

            const addWish = (
                index: number,
                albumId: string,
                wishedEditionId: string | null,
                releaseId: string | null,
                formats: string[],
            ) =>
                run(
                    `insert into wishlist_selections
                    (id, album_id, edition_id, release_id, formats)
                 values (?, ?, ?, ?, ?)`,
                    [
                        wishId(index),
                        albumId,
                        wishedEditionId,
                        releaseId,
                        JSON.stringify(formats),
                    ],
                );
            for (const [index, album] of previewWishlistAlbums.entries())
                await addWish(
                    index,
                    album.id,
                    album === albumWishAlbum
                        ? null
                        : await editionFor(
                              album.id,
                              album.wishlistReleaseId,
                              editionId(100 + index),
                          ),
                    album.wishlistReleaseId,
                    album.wishlistReleaseId ? [] : album.wishlistFormats,
                );
            await addWish(
                previewWishlistAlbums.length + 1,
                everyLevelWishes.albumId,
                null,
                null,
                everyLevelWishes.albumFormats,
            );
            await addWish(
                previewWishlistAlbums.length + 2,
                everyLevelWishes.albumId,
                await editionFor(
                    everyLevelWishes.albumId,
                    null,
                    editionId(202),
                ),
                null,
                everyLevelWishes.standardEditionFormats,
            );

            await run(
                `insert into editions (id, album_id, kind, name) values (?, ?, 'collector', ?)`,
                [
                    movedRelease.edition.id,
                    movedRelease.albumId,
                    movedRelease.edition.name,
                ],
            );
            await run(
                'insert into release_moves (release_id, edition_id) values (?, ?)',
                [movedRelease.id, movedRelease.edition.id],
            );

            await addWish(
                previewWishlistAlbums.length,
                unlistedWishedRelease.albumId,
                await editionFor(
                    unlistedWishedRelease.albumId,
                    unlistedWishedRelease.id,
                    editionId(201),
                ),
                unlistedWishedRelease.id,
                [],
            );
            for (const { id, albumId, movedTo } of unlistedReleases) {
                await run(
                    `insert into saved_albums (id, title, artist, credits, source_ids)
                 select ?, ?, artist, credits, ? from saved_albums where id = ?`,
                    [movedTo.id, movedTo.title, sourceIds(movedTo.id), albumId],
                );
                await run(
                    'update catalog_releases set album_id = ?, edition_id = null where id = ?',
                    [movedTo.id, id],
                );
            }
            // The entities loaded before still have the Releases.
            em.clear();
            for (const { albumId, movedTo } of unlistedReleases) {
                await derive(albumId);
                await derive(movedTo.id);
            }
            await derive(movedRelease.albumId);
        });
        return {
            libraryAlbums: previewAlbums.length,
            wishlistAlbums: previewWishlistAlbums.length,
            releases: previewReleases.length,
            backupPath,
        };
    } finally {
        await orm.close();
    }
}

/**
 * `npm run db:seed-with-demo-data`: seeds the database and prints what
 * happened, including any backup made before migrating. Returns false after
 * printing a refusal, failed backup or failed migration.
 */
export async function runSeedCommand(
    configDirectory: string,
    options: SeedDemoDatabaseOptions = {},
): Promise<boolean> {
    try {
        const summary = await seedDemoDatabase(configDirectory, options);
        if (summary.backupPath)
            console.info(backupMadeMessage(summary.backupPath));
        console.log(
            `Seeded ${getDatabasePath(configDirectory)} with the demo collection: ${summary.libraryAlbums} Library Albums, ${summary.wishlistAlbums} Wishlist Albums and ${summary.releases} Releases.`,
        );
        return true;
    } catch (error) {
        if (error instanceof DatabaseHoldsCollectionDataError) {
            console.error(error.message);
            return false;
        }
        if (reportMigrationFailure(error)) return false;
        throw error;
    }
}
