// A lock file that says which process holds it. Taking it is atomic, also when
// several processes find the lock of a dead process at the same moment, and a
// process removes only its own lock.
import { createHash, randomUUID } from 'node:crypto';
import { linkSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pidAlive } from './demo-record.mjs';

/** @param {unknown} error */
function errorCode(error) {
    return error instanceof Error && 'code' in error ? error.code : undefined;
}

/**
 * The text of a lock held by this process. It is unique, so it also tells one
 * lock from another.
 *
 * @param {Record<string, string>} details
 */
export function lockText(details) {
    return `${JSON.stringify({ pid: process.pid, id: randomUUID(), ...details })}\n`;
}

/** @param {string} path */
function readLock(path) {
    try {
        return readFileSync(path, 'utf8');
    } catch (error) {
        if (errorCode(error) === 'ENOENT') return undefined;
        throw error;
    }
}

/**
 * What a lock says, if its process still runs. Locks appear complete, so one
 * that cannot be parsed was damaged and belongs to no run.
 *
 * @param {string} text
 * @returns {Record<string, unknown> | undefined}
 */
function liveHolder(text) {
    try {
        const holder = JSON.parse(text);
        return Number.isInteger(holder?.pid) && pidAlive(holder.pid)
            ? holder
            : undefined;
    } catch {
        return undefined;
    }
}

/**
 * Creates the lock unless there is one, and returns whether it did. The text is
 * written beside the lock and linked there, so that no process ever reads a
 * half-written lock. Unlike a rename, a link fails when the lock exists.
 *
 * @param {string} path
 * @param {string} text
 */
function createLock(path, text) {
    const draft = `${path}.${randomUUID()}.draft`;
    try {
        writeFileSync(draft, text);
        linkSync(draft, path);
        return true;
    } catch (error) {
        if (errorCode(error) === 'EEXIST') return false;
        throw error;
    } finally {
        rmSync(draft, { force: true });
    }
}

/**
 * Tries once to take the lock at `path`. Returns whether it is taken and, when
 * another running process has it, what that lock says. With neither, the lock
 * is changing hands: try again. Windows can refuse access for a moment while
 * another process handles the file, which throws.
 *
 * @param {string} path
 * @param {string} text from `lockText`
 * @returns {{ taken: boolean, holder?: Record<string, unknown> }}
 */
export function tryLock(path, text) {
    if (createLock(path, text)) return { taken: true };
    const found = readLock(path);
    if (found === undefined) return { taken: false };
    if (found === text) return { taken: true };
    const holder = liveHolder(found);
    if (holder) return { taken: false, holder };

    // A stale lock. Only the process that holds the takeover lock named after
    // this very lock may remove it. A process that read the stale lock before
    // it was removed gets the takeover lock too late, and sees that below. If
    // a process dies during a takeover, its takeover lock is itself stale and
    // is taken over in the same way.
    const name = createHash('sha256').update(found).digest('hex').slice(0, 16);
    const takeover = `${path}.${name}.takeover`;
    if (!tryLock(takeover, text).taken) return { taken: false };
    try {
        if (readLock(path) !== found) return { taken: false };
        // Not a rename over it, which Windows refuses for good for some files.
        rmSync(path);
        return { taken: createLock(path, text) };
    } finally {
        unlock(takeover, text);
    }
}

/**
 * Removes the lock if it is this one. A lock that cannot be removed is left:
 * it is stale as soon as this process ends.
 *
 * @param {string} path
 * @param {string} text
 */
export function unlock(path, text) {
    try {
        if (readLock(path) === text) rmSync(path);
    } catch {
        // Left for the next process to take over.
    }
}
