import { tsImport } from 'tsx/esm/api';

const { getConfigDirectory } = await tsImport(
    '../src/db/config.ts',
    import.meta.url,
);
const { runSeedCommand } = await tsImport(
    '../src/demo-mode/seed.ts',
    import.meta.url,
);

// Pin the configuration directory so the printed path and the seeded
// database agree.
const configDirectory = getConfigDirectory();
process.env.DISCFOLIO_CONFIG_DIR = configDirectory;

if (!(await runSeedCommand(configDirectory))) process.exitCode = 1;
