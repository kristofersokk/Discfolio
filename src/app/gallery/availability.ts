/**
 * The component gallery is for developers: it is available in dev and demo
 * mode and not found in production builds.
 */
export function isGalleryAvailable(env: NodeJS.ProcessEnv = process.env) {
    return env.NODE_ENV !== 'production' || env.DISCFOLIO_DEMO_MODE === '1';
}
