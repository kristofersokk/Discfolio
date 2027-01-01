import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';
import type { Page } from 'playwright';
import { withDemoApp } from './support/demo-app.ts';

const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const committed = (subset: string) =>
    hash(readFileSync(`src/app/fonts/inter-${subset}.woff2`));

// One sample for each character set that Inter is served for.
const samples = {
    latin: 'Hamburgefonstiv',
    'latin-ext': 'ŁŐŰŠŽ',
    cyrillic: 'Земфира',
    'cyrillic-ext': 'ѢѲҘ',
    greek: 'Σωκράτης',
    'greek-ext': 'ἀἁἄ',
    vietnamese: 'ịặỗ',
};

/** Which fonts draw the text, as `[family, is a web font]`. */
async function fontsOf(page: Page, text: string) {
    await page.evaluate((content) => {
        const sample = document.createElement('p');
        sample.id = 'font-sample';
        sample.textContent = content;
        document.getElementById('font-sample')?.remove();
        document.body.append(sample);
    }, text);
    await page.evaluate(async () => {
        document.body.getBoundingClientRect();
        await document.fonts.ready;
    });
    const session = await page.context().newCDPSession(page);
    await session.send('DOM.enable');
    await session.send('CSS.enable');
    const { root } = await session.send('DOM.getDocument');
    const { nodeId } = await session.send('DOM.querySelector', {
        nodeId: root.nodeId,
        selector: '#font-sample',
    });
    const { fonts } = await session.send('CSS.getPlatformFontsForNode', {
        nodeId,
    });
    await session.detach();
    return fonts.map((font) => font.isCustomFont);
}

test('the app serves Inter from its own files', async () => {
    await withDemoApp('font', async (base, page) => {
        const served = new Map<string, Promise<string>>();
        page.on('response', (response) => {
            if (response.url().endsWith('.woff2'))
                served.set(response.url(), response.body().then(hash));
        });
        await page.goto(base);
        await page.waitForLoadState('networkidle');

        const preloaded = await page
            .locator('link[rel="preload"][as="font"]')
            .evaluateAll((links) =>
                links.map((link) => (link as HTMLLinkElement).href),
            );
        assert.deepEqual(
            (await Promise.all(preloaded.map((url) => served.get(url)))).sort(),
            [committed('latin'), committed('latin-ext')].sort(),
            'only Latin and Latin Extended are preloaded',
        );

        for (const [subset, text] of Object.entries(samples)) {
            assert.deepEqual(
                await fontsOf(page, text),
                [true],
                `${subset} is drawn by the web font`,
            );
            assert.ok(
                (await Promise.all(served.values())).includes(
                    committed(subset),
                ),
                `${subset} comes from its committed file, unchanged`,
            );
        }
        // Inter has no such characters: a font of the system draws them.
        assert.deepEqual(await fontsOf(page, '坂本龍一'), [false]);
    });
});

test('no source file downloads a font from Google at build time', () => {
    const users = globSync('src/**/*.{ts,tsx}').filter((file) =>
        readFileSync(file, 'utf8').includes('next/font/google'),
    );
    assert.deepEqual(users, []);
});
