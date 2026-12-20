import { resolve } from 'node:path';
import { migrateDatabaseOnStartup } from '../src/db/startup-migration.ts';

process.env.PORT ||= '47183';

const mode = process.argv[2];
if (mode !== 'dev' && mode !== 'start')
    throw new Error('Expected dev or start');

// The standalone server changes its working directory to .next/standalone, so
// pin the configuration directory first: the migrator and the server must open
// the same database.
process.env.DISCFOLIO_CONFIG_DIR = resolve(
    process.env.DISCFOLIO_CONFIG_DIR ?? '.data',
);

// The same startup migration as the Docker image (scripts/start-standalone.mjs).
await migrateDatabaseOnStartup();

if (mode === 'dev') {
    await import('next/dist/bin/next');
} else {
    await import('../.next/standalone/server.js');
}
