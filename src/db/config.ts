import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Migrator } from '@mikro-orm/migrations';
import { defineConfig, type Options } from '@mikro-orm/sqlite';
import {
    AlbumEntity,
    AlbumRefreshProgressEntity,
    ArtistDescriptionEntity,
    ArtistDiscographyEntity,
    ArtistWithoutImageEntity,
    CachedArtworkEntity,
    CachedArtistImageEntity,
    CatalogSearchCacheEntity,
    CatalogReleaseEntity,
    CopyEntity,
    EditionEntity,
    ReleaseDiscoveryEntity,
    ReleaseMoveEntity,
    SavedAlbumEligibilityEntity,
    WishlistSelectionEntity,
} from './entities.ts';
import { NumberedMigrationGenerator } from './migration-generator.ts';
import { refuseInQueuedWrite } from './write-queue.ts';

/**
 * The configuration directory: `DISCFOLIO_CONFIG_DIR`, or `.data` in the
 * working directory, as an absolute path. Launcher scripts pin it with this.
 */
export function getConfigDirectory(): string {
    // The directory is outside the build, wherever it is named: without the
    // comment, Turbopack traces the whole project into the standalone output.
    return resolve(
        /*turbopackIgnore: true*/ process.env.DISCFOLIO_CONFIG_DIR ?? '.data',
    );
}

export function getDatabasePath(
    configDirectory = getConfigDirectory(),
): string {
    return join(configDirectory, 'discfolio.sqlite');
}

/** The options every connection is opened with. Throws in a queued write. */
export function createDatabaseConfig(
    configDirectory = getConfigDirectory(),
): Options {
    refuseInQueuedWrite();
    mkdirSync(configDirectory, { recursive: true });

    return defineConfig({
        dbName: getDatabasePath(configDirectory),
        entities: [
            AlbumEntity,
            AlbumRefreshProgressEntity,
            ReleaseDiscoveryEntity,
            CatalogReleaseEntity,
            EditionEntity,
            ReleaseMoveEntity,
            CopyEntity,
            WishlistSelectionEntity,
            CachedArtworkEntity,
            CachedArtistImageEntity,
            CatalogSearchCacheEntity,
            SavedAlbumEligibilityEntity,
            ArtistDescriptionEntity,
            ArtistDiscographyEntity,
            ArtistWithoutImageEntity,
        ],
        extensions: [Migrator],
        migrations: {
            path: join(process.cwd(), 'migrations'),
            pathTs: join(process.cwd(), 'migrations'),
            generator: NumberedMigrationGenerator,
        },
    });
}
