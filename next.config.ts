import type { NextConfig } from 'next';

// `npm run demo` and the browser tests run their own dev servers. They set
// DISCFOLIO_NEXT_DIST_DIR to a build name so those servers build into
// `.builds/<name>` and can run alongside `npm run dev`, which holds a lock on
// `.next`. They use tsconfig.isolated.json so Next.js does not add their generated types to
// tsconfig.json.
const buildName = process.env.DISCFOLIO_NEXT_DIST_DIR;
if (buildName && !/^[a-z-]+$/u.test(buildName)) {
    throw new Error(
        'DISCFOLIO_NEXT_DIST_DIR must be a build name of lowercase letters and hyphens.',
    );
}

const nextConfig: NextConfig = {
    output: 'standalone',
    outputFileTracingExcludes: {
        '/*': ['./.data/**/*'],
        'next-server': ['./.data/**/*'],
    },
    ...(buildName
        ? {
              distDir: `.builds/${buildName}`,
              typescript: { tsconfigPath: 'tsconfig.isolated.json' },
          }
        : {}),
};

export default nextConfig;
