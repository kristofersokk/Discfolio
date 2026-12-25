import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return sources(path);
        return entry.name.endsWith('.tsx') ? [path] : [];
    });
}

test('no raw button element or button class is left outside the shared Button', () => {
    const offenders = sources('src').filter(
        (path) =>
            !path.endsWith(join('atoms', 'button.tsx')) &&
            /<button\b|className=['"{`][^'"}`]*(?<![\w-])(button|secondary-button|toast-dismiss)(?![\w-])/.test(
                readFileSync(path, 'utf8'),
            ),
    );
    assert.deepEqual(offenders, []);
});
