import { createServer } from 'node:http';
import next from 'next';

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
