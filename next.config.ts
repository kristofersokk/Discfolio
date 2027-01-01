import type { NextConfig } from 'next';

// `npm run demo` and the tests have builds of their own. They set
// DISCFOLIO_NEXT_DIST_DIR to a build name, which puts the build in
// `.builds/<name>`, so they can run alongside `npm run dev`, which holds a lock
// on `.next`. They use tsconfig.isolated.json so Next.js does not add their
// generated types to tsconfig.json.
const buildName = process.env.DISCFOLIO_NEXT_DIST_DIR;
if (buildName && !/^[a-z-]+$/u.test(buildName)) {
    throw new Error(
        'DISCFOLIO_NEXT_DIST_DIR must be a build name of lowercase letters and hyphens.',
    );
}

const nextConfig: NextConfig = {
    output: 'standalone',
    // The start script migrates the database with these before the server runs,
    // outside the build. Bundled, they would be missing from the output's
    // `node_modules`.
    serverExternalPackages: ['@mikro-orm/migrations', '@mikro-orm/sqlite'],
    outputFileTracingExcludes: {
        '/*': ['./.data/**/*'],
        'next-server': ['./.data/**/*'],
    },
    // The app serves the font files, whose license text has to come with them.
    outputFileTracingIncludes: { '/*': ['./src/app/fonts/OFL.txt'] },
    ...(buildName
        ? {
              distDir: `.builds/${buildName}`,
              typescript: { tsconfigPath: 'tsconfig.isolated.json' },
          }
        : {}),
};

export default nextConfig;
