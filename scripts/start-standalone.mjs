import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { migrateDatabaseOnStartup } from '../src/db/startup-migration.ts';

// The same startup migration as `npm run dev` and `npm start`
// (scripts/run-server.mjs).
await migrateDatabaseOnStartup();

const server = spawn(process.execPath, ['server.js'], { stdio: 'inherit' });
let shutdownSignal;
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
        shutdownSignal = signal;
        server.kill(signal);
    });
}

const [exitCode, exitSignal] = await once(server, 'exit');
process.exitCode = exitCode ?? (shutdownSignal === exitSignal ? 0 : 1);
