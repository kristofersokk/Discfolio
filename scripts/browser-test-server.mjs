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
server.listen(port, hostname);

process.on('SIGTERM', () => {
    server.close(() => {
        void app.close().finally(() => process.exit());
    });
});
