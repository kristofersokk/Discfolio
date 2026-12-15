import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
    output: 'standalone',
    outputFileTracingExcludes: {
        '/*': ['./.data/**/*'],
        'next-server': ['./.data/**/*'],
    },
};

export default nextConfig;
