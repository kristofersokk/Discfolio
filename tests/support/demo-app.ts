import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright';
import { seedDemoDatabase } from '@/demo-mode/seed';

/**
 * Starts the app on a fresh demo database, opens a browser page limited to
 * it, and runs `work` with them, closing everything afterwards.
 */
export async function withDemoApp(
    name: string,
    work: (base: string, page: Page) => Promise<void>,
) {
    const directory = mkdtempSync(join(process.cwd(), '.scratch', `${name}-`));
    const configDirectory = join(directory, 'config');
    await seedDemoDatabase(configDirectory);
    const portServer = createServer();
    portServer.listen(0, '127.0.0.1');
    await once(portServer, 'listening');
    const address = portServer.address();
    assert.ok(address && typeof address !== 'string');
    const port = address.port;
    await new Promise<void>((resolve, reject) =>
        portServer.close((error) => (error ? reject(error) : resolve())),
    );
    const fontMock = join(directory, 'font.cjs');
    writeFileSync(
        fontMock,
        `module.exports = new Proxy({}, { get: () => "@font-face { font-family: 'Inter'; src: url(https://example.invalid/inter.woff2) format('woff2'); }" });`,
    );
    const child = spawn(
        process.execPath,
        [join(process.cwd(), 'scripts', 'browser-test-server.mjs')],
        {
            windowsHide: true,
            cwd: process.cwd(),
            env: {
                ...process.env,
                PORT: String(port),
                DISCFOLIO_CONFIG_DIR: configDirectory,
                DISCFOLIO_MUSICBRAINZ_URL: 'http://127.0.0.1:1/',
                DISCFOLIO_ARTWORK_URL: 'http://127.0.0.1:1/',
                NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fontMock,
                NEXT_TELEMETRY_DISABLED: '1',
                TEMP: directory,
                TMP: directory,
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        },
    );
    let logs = '';
    child.stdout.on('data', (data: Buffer) => {
        logs += data.toString();
    });
    child.stderr.on('data', (data: Buffer) => {
        logs += data.toString();
    });
    let browser;
    try {
        const base = `http://127.0.0.1:${port}`;
        const deadline = Date.now() + 90_000;
        while (true) {
            if (child.exitCode !== null) throw new Error(logs);
            try {
                if ((await fetch(base)).ok) break;
            } catch {}
            if (Date.now() > deadline)
                throw new Error(`Server did not start: ${logs}`);
            await new Promise((resolve) => setTimeout(resolve, 250));
        }
        browser = await chromium.launch({
            env: { ...process.env, TEMP: directory, TMP: directory },
        });
        const page = await browser.newPage();
        await page.route('**/*', (route) =>
            new URL(route.request().url()).origin === base
                ? route.continue()
                : route.abort(),
        );
        await work(base, page);
    } catch (error) {
        throw new Error(`${String(error)}\n${logs}`, { cause: error });
    } finally {
        await browser?.close();
        child.kill();
        if (child.exitCode === null) await once(child, 'exit');
        rmSync(directory, { recursive: true, force: true });
    }
}
