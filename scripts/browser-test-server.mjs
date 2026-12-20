import { createServer } from 'node:http';
import next from 'next';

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

for (const endpoint of [
    process.env.DISCFOLIO_MUSICBRAINZ_URL,
    process.env.DISCFOLIO_ARTWORK_URL,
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

// Build outside `.next` so this server can run alongside `npm run dev`.
process.env.DISCFOLIO_NEXT_DIST_DIR ||= '.next-test';

const port = Number(process.env.PORT);
const hostname = '127.0.0.1';
const app = next({
    dev: true,
    webpack: true,
    dir: process.cwd(),
    hostname,
    port,
});
await app.prepare();
const server = createServer(app.getRequestHandler());
const upgradedSockets = new Set();
server.on('upgrade', (_request, socket) => {
    upgradedSockets.add(socket);
    socket.on('close', () => {
        upgradedSockets.delete(socket);
    });
});
server.listen(port, hostname);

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
