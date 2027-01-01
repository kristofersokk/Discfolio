// Serves the app for tests and demo mode. By default it serves the production
// build that `npm test` made in `.builds/test`; with --dev it runs `next dev`
// in the build folder that DISCFOLIO_NEXT_DIST_DIR names, for the dev-only
// features (demo mode and the component gallery).
import { once } from 'node:events';
import { createServer } from 'node:http';

if (
    !process.env.DISCFOLIO_CONFIG_DIR ||
    !process.env.DISCFOLIO_MUSICBRAINZ_URL ||
    !process.env.DISCFOLIO_ARTWORK_URL
) {
    console.error(
        'Browser tests require isolated storage and catalog settings.',
    );
    process.exit(1);
}

// Only the demo serves these three. For other tests nothing listens there, so an
// Artist's image and description are never fetched from the public services.
process.env.DISCFOLIO_WIKIDATA_URL ??= 'http://127.0.0.1:1/';
process.env.DISCFOLIO_COMMONS_URL ??= 'http://127.0.0.1:1/';
process.env.DISCFOLIO_WIKIPEDIA_URL ??= 'http://127.0.0.1:1/';

for (const endpoint of [
    process.env.DISCFOLIO_MUSICBRAINZ_URL,
    process.env.DISCFOLIO_ARTWORK_URL,
    process.env.DISCFOLIO_WIKIDATA_URL,
    process.env.DISCFOLIO_COMMONS_URL,
    process.env.DISCFOLIO_WIKIPEDIA_URL,
]) {
    let url;
    try {
        url = new URL(endpoint);
    } catch {
        console.error('Browser tests require local catalog endpoints.');
        process.exit(1);
    }
    if (
        url.protocol !== 'http:' ||
        !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    ) {
        console.error('Browser tests require local catalog endpoints.');
        process.exit(1);
    }
}

const testBuild = 'test';
const dev = process.argv.includes('--dev');
if (dev) {
    // Each dev server needs a folder of its own, outside `.next`, so it can run
    // alongside `npm run dev` and never replaces the test build.
    const name = process.env.DISCFOLIO_NEXT_DIST_DIR;
    if (!name || name === testBuild) {
        console.error(
            `A dev server needs a build name of its own in DISCFOLIO_NEXT_DIST_DIR, other than "${testBuild}".`,
        );
        process.exit(1);
    }
} else {
    // Set by tests/setup/build-test-app.mjs, so a stale build is never served.
    if (process.env.DISCFOLIO_TEST_BUILD !== '1') {
        console.error(
            'App tests need the test build of their own run. Run them with: npm test -- <file>',
        );
        process.exit(1);
    }
    process.env.DISCFOLIO_NEXT_DIST_DIR = testBuild;
}
process.env.NODE_ENV = dev ? 'development' : 'production';

const port = Number(process.env.PORT);
const hostname = '127.0.0.1';
// The port is taken before the app is prepared, which takes seconds, so that no
// other test gets it meanwhile. If one has it already, this ends the process, or
// the test would go on against that server. Requests wait until the app is ready.
const ready = Promise.withResolvers();
const server = createServer((request, response) => {
    void ready.promise.then((handle) => handle(request, response));
});
server.listen(port, hostname);
await once(server, 'listening');
// Imported here because Next.js and React read NODE_ENV as they load.
const { default: next } = await import('next');
const app = next({
    dev,
    ...(dev && { webpack: true }),
    dir: process.cwd(),
    hostname,
    port,
});
await app.prepare();
ready.resolve(app.getRequestHandler());
const upgradedSockets = new Set();
server.on('upgrade', (_request, socket) => {
    upgradedSockets.add(socket);
    socket.on('close', () => {
        upgradedSockets.delete(socket);
    });
});

process.on('SIGTERM', () => {
    server.close(() => {
        void app.close().then(
            () => process.exit(0),
            (error) => {
                console.error('Failed to close test application:', error);
                process.exit(1);
            },
        );
    });
    for (const socket of upgradedSockets) socket.destroy();
});
