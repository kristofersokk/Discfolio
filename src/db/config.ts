import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Migrator } from '@mikro-orm/migrations';
import { defineConfig, type Options } from '@mikro-orm/sqlite';
import {
    AlbumEntity,
    AlbumRefreshProgressEntity,
    CachedArtworkEntity,
    CachedArtistImageEntity,
    CatalogSearchCacheEntity,
    CatalogReleaseEntity,
    CopyEntity,
    EditionEntity,
    NamedEditionEntity,
    ReleaseDiscoveryEntity,
    SavedAlbumEligibilityEntity,
    StandardEditionEntity,
    WishlistEntryEntity,
    WishlistSelectionEntity,
} from './entities.ts';
import { NumberedMigrationGenerator } from './migration-generator.ts';

/**
 * The configuration directory: `DISCFOLIO_CONFIG_DIR`, or `.data` in the
 * working directory, as an absolute path. Launcher scripts pin it with this.
 */
export function getConfigDirectory(): string {
    return resolve(process.env.DISCFOLIO_CONFIG_DIR ?? '.data');
}

export function getDatabasePath(
    configDirectory = getConfigDirectory(),
): string {
    return join(configDirectory, 'discfolio.sqlite');
}

export function createDatabaseConfig(
    configDirectory = getConfigDirectory(),
): Options {
    mkdirSync(configDirectory, { recursive: true });

    return defineConfig({
        dbName: getDatabasePath(configDirectory),
        entities: [
            AlbumEntity,
            AlbumRefreshProgressEntity,
            StandardEditionEntity,
            WishlistEntryEntity,
            NamedEditionEntity,
            ReleaseDiscoveryEntity,
            CatalogReleaseEntity,
            EditionEntity,
            CopyEntity,
            WishlistSelectionEntity,
            CachedArtworkEntity,
            CachedArtistImageEntity,
            CatalogSearchCacheEntity,
            SavedAlbumEligibilityEntity,
        ],
        extensions: [Migrator],
        migrations: {
            path: join(process.cwd(), 'migrations'),
            pathTs: join(process.cwd(), 'migrations'),
            generator: NumberedMigrationGenerator,
        },
    });
}
