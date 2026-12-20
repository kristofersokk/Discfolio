// Preloaded by `npm test` (node --import). Node's test runner does not read
// tsconfig paths, so this resolves the path aliases in tsconfig.json's
// `compilerOptions.paths` (`@/*` for `src/*`, `@migrations/*` for
// `migrations/*`) the way Next.js does. Other specifiers resolve natively.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = join(import.meta.dirname, '..', '..');
// tsconfig.json is plain JSON (no comments or trailing commas), so JSON.parse
// reads it. Each entry maps `prefix*` to [`./directory/*`]; the longest
// matching prefix wins, as in TypeScript.
const { paths } = JSON.parse(
    readFileSync(join(root, 'tsconfig.json'), 'utf8'),
).compilerOptions;
const aliases = Object.entries(paths)
    .map(([pattern, [target]]) => [
        pattern.replace(/\*$/, ''),
        join(root, target.replace(/\*$/, '')),
    ])
    .sort(([a], [b]) => b.length - a.length);
const candidates = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];

function resolveAlias(specifier) {
    const alias = aliases.find(([prefix]) => specifier.startsWith(prefix));
    if (!alias) return null;
    const [prefix, directory] = alias;
    const base = join(directory, specifier.slice(prefix.length));
    for (const suffix of candidates) {
        const path = base + suffix;
        if (existsSync(path) && statSync(path).isFile())
            return pathToFileURL(path).href;
    }
    return null;
}

registerHooks({
    resolve(specifier, context, nextResolve) {
        const url = resolveAlias(specifier);
        if (url) return nextResolve(url, context);
        return nextResolve(specifier, context);
    },
});
