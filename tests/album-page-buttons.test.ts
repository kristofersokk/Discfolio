import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const albumPage = join(process.cwd(), 'src', 'app', 'albums', '[id]');
const files = [
    ...readdirSync(albumPage)
        .filter((name) => name.endsWith('.tsx'))
        .map((name) => join(albumPage, name)),
    join(process.cwd(), 'src', 'app', 'album-artwork.tsx'),
    join(process.cwd(), 'src', 'app', 'catalog-source-menu.tsx'),
];

describe('the Album page buttons', () => {
    for (const file of files) {
        it(`${file.split(/[\\/]/).slice(-2).join('/')} uses the shared Button`, () => {
            const source = readFileSync(file, 'utf8');
            const problems = [
                [/<button\b/, 'a raw button element'],
                [
                    /className=['"{`][^'"`]*(?<![-\w])(?:button|secondary-button)(?![-\w])/,
                    'a global button class',
                ],
                [
                    /<(?:Menu\.Trigger|Dialog\.Close)\b(?![^>]*\brender=)/,
                    'a Menu trigger or Dialog close not rendered as a Button',
                ],
            ].flatMap(([pattern, problem]) =>
                (pattern as RegExp).test(source) ? [problem as string] : [],
            );
            assert.deepEqual(problems, []);
        });
    }
});
