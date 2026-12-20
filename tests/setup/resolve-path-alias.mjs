// Preloaded by `npm test` (node --import). Node's test runner does not read
// tsconfig paths, so this resolves the `@/*` alias (tsconfig: "@/*" ->
// "./src/*") the way Next.js does. Other specifiers resolve natively.
import { existsSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const source = join(import.meta.dirname, '..', '..', 'src');
const candidates = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];

function resolveAlias(specifier) {
    const base = join(source, specifier.slice(2));
    for (const suffix of candidates) {
        const path = base + suffix;
        if (existsSync(path) && statSync(path).isFile())
            return pathToFileURL(path).href;
    }
    return null;
}

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.startsWith('@/')) {
            const url = resolveAlias(specifier);
            if (url) return nextResolve(url, context);
        }
        return nextResolve(specifier, context);
    },
});
