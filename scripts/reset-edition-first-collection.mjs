import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig, getDatabasePath } from '../src/db/config.ts';

const database = resolve(getDatabasePath());
const marker = `${database}.edition-first-reset-complete`;
if (existsSync(marker)) {
    console.error(
        'The one-time Edition-first collection reset has already completed.',
    );
    process.exitCode = 1;
} else if (!existsSync(database)) {
    console.error(`No existing database found at ${database}.`);
    process.exitCode = 1;
} else {
    const timestamp = new Date().toISOString().replaceAll(/[:.]/gu, '-');
    const backup = join(
        dirname(database),
        `${basename(database, '.sqlite')}.before-edition-first-reset-${timestamp}.sqlite`,
    );
    console.log(
        `This reset permanently removes all Library and Wishlist selections, Editions, catalog Releases and corrections, cached catalog data, and artwork from ${database}.`,
    );
    console.log(`A SQLite backup will be created at ${backup}.`);
    console.log(
        'Stop the application and all other database users before continuing.',
    );
    console.log('Type reset edition-first collection to confirm:');

    const input = createInterface({
        input: process.stdin,
        crlfDelay: Infinity,
    });
    let confirmation;
    for await (const line of input) {
        confirmation = line;
        break;
    }

    if (confirmation !== 'reset edition-first collection') {
        console.error('Edition-first collection reset cancelled.');
        process.exitCode = 1;
    } else {
        const config = createDatabaseConfig();
        let current;
        let backupReady = false;
        try {
            current = await MikroORM.init({
                ...config,
                migrations: {
                    ...config.migrations,
                    snapshot: false,
                },
            });
            await current.em.getConnection().execute('vacuum into ?', [backup]);
            backupReady = true;
        } catch (error) {
            console.error('Could not create the pre-reset database backup.');
            console.error(error);
            process.exitCode = 1;
        } finally {
            await current?.close();
        }

        if (backupReady) {
            try {
                for (const suffix of ['', '-wal', '-shm', '-journal']) {
                    rmSync(`${database}${suffix}`, { force: true });
                }

                const fresh = await MikroORM.init({
                    ...config,
                    migrations: {
                        ...config.migrations,
                        snapshot: false,
                    },
                });
                try {
                    await fresh.migrator.up();
                } finally {
                    await fresh.close();
                }

                writeFileSync(marker, `${backup}\n`, { flag: 'wx' });
                console.log('Edition-first collection reset completed.');
                console.log(`Backup retained at ${backup}.`);
            } catch (error) {
                console.error('The reset did not complete successfully.');
                console.error(error);
                console.error(
                    `Restore the backup at ${backup} before starting the application.`,
                );
                process.exitCode = 1;
            }
        }
    }
}
