/**
 * The component gallery is for developers: it is available in dev and demo
 * mode and not found in production builds. Demo mode runs a dev server, so
 * `NODE_ENV` alone decides. `next start` and the standalone server always set
 * it to production, so they never show the page, whatever else is set.
 */
export function isGalleryAvailable(env: NodeJS.ProcessEnv = process.env) {
    return env.NODE_ENV !== 'production';
}
