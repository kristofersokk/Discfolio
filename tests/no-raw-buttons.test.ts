import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// The Album page and its dialogs move in ticket 18/06; drop this list there.
const albumPage = [
    join('src', 'app', 'albums'),
    join('src', 'app', 'catalog-source-menu.tsx'),
    join('src', 'app', 'release-artwork.tsx'),
];

function sources(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (albumPage.some((skip) => path.startsWith(skip))) return [];
        if (entry.isDirectory()) return sources(path);
        return /\.tsx$/.test(entry.name) ? [path] : [];
    });
}

test('no raw button element or button class is left outside the shared Button', () => {
    const offenders = sources('src').filter(
        (path) =>
            !path.endsWith(join('atoms', 'button.tsx')) &&
            /<button\b|className=['"{`][^'"}`]*\b(button|secondary-button|toast-dismiss)\b/.test(
                readFileSync(path, 'utf8'),
            ),
    );
    assert.deepEqual(offenders, []);
});
