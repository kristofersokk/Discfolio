// Preloaded by `npm test` (node --import). Node's test runner does not read
// tsconfig paths, so this resolves the `@/*` aliases (tsconfig:
// "@/migrations/*" -> "./migrations/*", "@/*" -> "./src/*") the way Next.js
// does. Other specifiers resolve natively.
import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = join(import.meta.dirname, '..', '..');
const aliases = [
    ['@/migrations/', join(root, 'migrations')],
    ['@/', join(root, 'src')],
];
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
