import { readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';

const oneDayMs = 24 * 60 * 60 * 1000;

/**
 * Removes `discfolio-demo-*` folders in the temp folder that were last
 * modified more than a day ago, except `keep` (the folder of a running demo).
 * Returns the removed paths. Never throws: a folder that cannot be removed is
 * left for the next start.
 *
 * @param {{ tempRoot?: string, keep?: string, now?: number, maxAgeMs?: number }} [options]
 */
export function removeOldDemoFolders({
    tempRoot = tmpdir(),
    keep = undefined,
    now = Date.now(),
    maxAgeMs = oneDayMs,
} = {}) {
    let names;
    try {
        names = readdirSync(tempRoot);
    } catch {
        return [];
    }
    const kept = keep ? resolve(keep) : undefined;
    const removed = [];
    for (const name of names) {
        if (!name.startsWith('discfolio-demo-')) continue;
        const path = join(tempRoot, name);
        if (kept && resolve(path) === kept) continue;
        try {
            const stats = statSync(path);
            if (!stats.isDirectory() || now - stats.mtimeMs <= maxAgeMs)
                continue;
            rmSync(path, {
                recursive: true,
                force: true,
                maxRetries: 3,
                retryDelay: 200,
            });
            removed.push(path);
        } catch {
            // Left for the next start.
        }
    }
    return removed;
}
