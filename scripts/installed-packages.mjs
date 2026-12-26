// Part of the pre-commit hook: the packages in node_modules are those of
// package-lock.json. `.githooks/pre-commit` runs it from the root of the
// checkout, once it knows that an install is there. It only reads the two
// lockfiles, because starting npm would slow every commit.
import { readFileSync } from 'node:fs';

/**
 * The part of an entry in a lockfile's `packages` that is read here. A linked
 * folder has no version.
 *
 * @typedef {{ version?: string, optional?: boolean }} LockedPackage
 */

const SHOWN = 5;

/**
 * Compares versions only: npm may write other fields of the same package
 * differently in the two files.
 *
 * @param {Record<string, LockedPackage>} locked `packages` of package-lock.json
 * @param {Record<string, LockedPackage>} installed `packages` of the record npm
 *     writes after an install, node_modules/.package-lock.json
 * @returns {string | undefined} why the commit is refused
 */
export function checkInstalled(locked, installed) {
    const differences = [];
    for (const path of new Set([
        ...Object.keys(locked),
        ...Object.keys(installed),
    ])) {
        // The project itself, which only package-lock.json lists.
        if (path === '') continue;
        const wanted = locked[path];
        const found = installed[path];
        // npm skips an optional package that is for another platform or that
        // failed to install, and records neither.
        if (!found && wanted?.optional) continue;
        if (wanted && found && wanted.version === found.version) continue;
        const name = path.replace(/^node_modules\//u, '');
        const version = wanted?.version ?? '';
        if (!found) differences.push(`${name} ${version} is not installed`);
        else if (!wanted)
            differences.push(
                `${name} ${found.version ?? ''} is installed but not in the lockfile`,
            );
        else
            differences.push(
                `${name} is ${found.version ?? 'a link'} instead of ${version || 'a link'}`,
            );
    }
    if (differences.length === 0) return undefined;
    const lines = differences.slice(0, SHOWN);
    if (differences.length > SHOWN)
        lines.push(`and ${differences.length - SHOWN} more`);
    return [
        'Commit refused: the installed dependencies do not match package-lock.json. Run npm ci, then git commit.',
        ...lines.map((line) => `  ${line}`),
    ].join('\n');
}

/**
 * @param {string} file
 * @returns {Record<string, LockedPackage>}
 */
function readPackages(file) {
    return JSON.parse(readFileSync(file, 'utf8')).packages;
}

if (import.meta.main) {
    const refusal = checkInstalled(
        readPackages('package-lock.json'),
        readPackages('node_modules/.package-lock.json'),
    );
    if (refusal !== undefined) {
        console.error(refusal);
        process.exitCode = 1;
    }
}
