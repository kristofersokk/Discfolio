import { resolve } from 'node:path';
import { tsImport } from 'tsx/esm/api';

// Resolve the configuration directory the way the app does, and pin it so the
// printed path and the seeded database agree.
const configDirectory = resolve(process.env.DISCFOLIO_CONFIG_DIR ?? '.data');
process.env.DISCFOLIO_CONFIG_DIR = configDirectory;

const { getDatabasePath } = await tsImport(
    '../src/db/config.ts',
    import.meta.url,
);
const { MigrationFailedError } = await tsImport(
    '../src/db/startup-migration.ts',
    import.meta.url,
);
const { DatabaseHoldsCollectionDataError, seedDemoDatabase } = await tsImport(
    '../src/demo-mode/seed.ts',
    import.meta.url,
);

try {
    const summary = await seedDemoDatabase(configDirectory);
    console.log(
        `Seeded ${getDatabasePath(configDirectory)} with the demo collection: ${summary.libraryAlbums} Library Albums, ${summary.wishlistAlbums} Wishlist Albums and ${summary.releases} Releases.`,
    );
} catch (error) {
    if (error instanceof DatabaseHoldsCollectionDataError) {
        console.error(error.message);
    } else if (error instanceof MigrationFailedError) {
        console.error(error.message);
        if (error.backupPath)
            console.error(
                `The database backup made before migrating is kept at ${error.backupPath}`,
            );
    } else {
        throw error;
    }
    process.exitCode = 1;
}
