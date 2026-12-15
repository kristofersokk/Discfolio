import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Migrator } from '@mikro-orm/migrations';
import { defineConfig, type Options } from '@mikro-orm/sqlite';
import {
    AlbumEntity,
    CatalogReleaseEntity,
    NamedEditionEntity,
    StandardEditionEntity,
    WishlistEntryEntity,
} from './entities.ts';
import { NumberedMigrationGenerator } from './migration-generator.ts';

export function createDatabaseConfig(
    configDirectory = process.env.DISCFOLIO_CONFIG_DIR ??
        join(process.cwd(), '.data'),
): Options {
    mkdirSync(configDirectory, { recursive: true });

    return defineConfig({
        dbName: join(configDirectory, 'discfolio.sqlite'),
        entities: [
            AlbumEntity,
            StandardEditionEntity,
            WishlistEntryEntity,
            NamedEditionEntity,
            CatalogReleaseEntity,
        ],
        extensions: [Migrator],
        migrations: {
            path: join(process.cwd(), 'migrations'),
            pathTs: join(process.cwd(), 'migrations'),
            generator: NumberedMigrationGenerator,
        },
    });
}
