import assert from 'node:assert/strict';
import { once } from 'node:events';
import { cpSync, readdirSync, realpathSync } from 'node:fs';
import { basename, join, sep } from 'node:path';

/** Copies the standalone output to `app`, which does not exist yet. */
export function copyOutput(output, app) {
    // A link out of the output would find packages in the repository. This is
    // checked before the copy, which has what the links point to instead.
    const root = realpathSync.native(output) + sep;
    for (const entry of readdirSync(output, {
        recursive: true,
        withFileTypes: true,
    })) {
        if (!entry.isSymbolicLink()) continue;
        const link = join(entry.parentPath, entry.name);
        assert.ok(
            realpathSync.native(link).startsWith(root),
            `${link} leads out of the output.`,
        );
    }
    cpSync(output, app, {
        recursive: true,
        dereference: true,
        // The build copies .env files into the output.
        filter: (source) => !basename(source).startsWith('.env'),
    });
}

/** Ends the child process, if it has not ended yet, and waits for it. */
export async function stop(child) {
    // A killed child has a signal code instead of an exit code.
    if (child && child.exitCode === null && child.signalCode === null) {
        const exited = once(child, 'exit');
        child.kill();
        await exited;
    }
}
