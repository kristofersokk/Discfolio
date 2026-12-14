import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Migrator } from '@mikro-orm/migrations';
import { defineConfig } from '@mikro-orm/sqlite';

export function createDatabaseConfig(
    configDirectory = process.env.DISCFOLIO_CONFIG_DIR ??
        join(process.cwd(), '.data'),
) {
    mkdirSync(configDirectory, { recursive: true });

    return defineConfig({
        dbName: join(configDirectory, 'discfolio.sqlite'),
        entities: [],
        discovery: { warnWhenNoEntities: false },
        extensions: [Migrator],
        migrations: {
            path: join(process.cwd(), 'migrations'),
            pathTs: join(process.cwd(), 'migrations'),
        },
    });
}
