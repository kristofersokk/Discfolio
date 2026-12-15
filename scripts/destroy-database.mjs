import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { z } from 'zod';
import { getDatabasePath } from '../src/db/config.ts';

const database = resolve(getDatabasePath());
console.log(
    `This permanently deletes ${database} and its SQLite sidecar files. Stop all database users and back up your data first.`,
);
console.log('Type destroy to confirm:');

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
let confirmation;
for await (const line of input) {
    confirmation = line;
    break;
}

if (!z.literal('destroy').safeParse(confirmation).success) {
    console.error('Database destruction cancelled.');
    process.exitCode = 1;
} else {
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
        rmSync(`${database}${suffix}`, { force: true });
    }
    console.log('Database files removed, if present.');
}
