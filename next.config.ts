import type { NextConfig } from 'next';

// `npm run demo` and the browser tests run their own dev servers. They set
// DISCFOLIO_NEXT_DIST_DIR so those servers build into a separate directory
// and can run alongside `npm run dev`, which holds a lock on `.next`. They use
// tsconfig.isolated.json so Next.js does not add their generated types to
// tsconfig.json.
const isolatedDistDir = process.env.DISCFOLIO_NEXT_DIST_DIR;
if (isolatedDistDir && !/^\.next-[a-z]+$/u.test(isolatedDistDir)) {
    throw new Error('DISCFOLIO_NEXT_DIST_DIR must look like .next-<name>.');
}

const nextConfig: NextConfig = {
    output: 'standalone',
    outputFileTracingExcludes: {
        '/*': ['./.data/**/*'],
        'next-server': ['./.data/**/*'],
    },
    ...(isolatedDistDir
        ? {
              distDir: isolatedDistDir,
              typescript: { tsconfigPath: 'tsconfig.isolated.json' },
          }
        : {}),
};

export default nextConfig;
