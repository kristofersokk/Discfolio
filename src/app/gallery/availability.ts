/**
 * The component gallery is for developers: it is available in dev and demo
 * mode and not found in production builds. Demo mode runs a dev server, so
 * `NODE_ENV` alone decides. The page is prerendered, so the build's env is
 * what counts, and a production build never ships it, whatever else is set.
 */
export function isGalleryAvailable(env: NodeJS.ProcessEnv = process.env) {
    return env.NODE_ENV !== 'production';
}
