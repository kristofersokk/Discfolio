import { createHash } from 'node:crypto';

/**
 * The `?v=` revision of an image: a SHA-256 hash of its bytes. `data` is the
 * image as stored, in base64.
 */
export function imageRevision(data: string): string {
    return createHash('sha256')
        .update(Buffer.from(data, 'base64'))
        .digest('hex');
}

/** An uncached redirect from an image route to its current revision. */
export function redirectToRevision(url: URL, revision: string): Response {
    const target = new URL(url);
    target.searchParams.set('v', revision);
    return new Response(null, {
        status: 307,
        headers: {
            Location: `${target.pathname}${target.search}`,
            'Cache-Control': 'no-store',
        },
    });
}
