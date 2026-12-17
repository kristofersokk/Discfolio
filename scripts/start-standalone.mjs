import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { MikroORM } from '@mikro-orm/sqlite';
import { createDatabaseConfig } from '../src/db/config.ts';

const orm = await MikroORM.init(createDatabaseConfig());
try {
    const applied = await orm.migrator.up();
    console.info(`Database migrations complete (${applied.length} applied).`);
} finally {
    await orm.close();
}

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
