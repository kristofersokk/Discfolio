import { albumIdSchema } from '@/catalog/schemas';
import { exactReleaseArtwork, type Artwork } from '@/library/artwork';
import { imageRevision, redirectToRevision } from '@/library/image-revision';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const revisionSchema = z.string().regex(/^[0-9a-f]{64}$/iu);
const noCache = { 'Cache-Control': 'no-store' };

/**
 * Release covers are not stored on the server, so the image a redirect was
 * hashed from is kept briefly for the hashed request that follows it. Each
 * is used once, so Cover Art Archive is asked once per cover view.
 */
const redirected = new Map<
    string,
    { revision: string; artwork: Artwork; until: number }
>();
const REDIRECTED_MS = 60_000;
const REDIRECTED_LIMIT = 200;

function remember(id: string, revision: string, artwork: Artwork) {
    const now = Date.now();
    for (const [key, entry] of redirected)
        if (entry.until <= now) redirected.delete(key);
    redirected.delete(id);
    redirected.set(id, { revision, artwork, until: now + REDIRECTED_MS });
    const oldest = redirected.keys().next().value;
    if (redirected.size > REDIRECTED_LIMIT && oldest !== undefined)
        redirected.delete(oldest);
}

function takeRedirected(id: string, revision: string | undefined) {
    const entry = redirected.get(id);
    if (!entry || !revision) return null;
    redirected.delete(id);
    return entry.until > Date.now() && entry.revision === revision.toLowerCase()
        ? entry.artwork
        : null;
}

function imageResponse(artwork: Artwork): Response {
    return new Response(Buffer.from(artwork.data, 'base64'), {
        headers: {
            'Cache-Control': 'public, max-age=604800, immutable',
            'Content-Type': artwork.contentType,
            'X-Content-Type-Options': 'nosniff',
        },
    });
}

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
    const id = albumIdSchema.safeParse((await params).id);
    if (!id.success)
        return Response.json(
            { error: 'Invalid Release ID.' },
            { status: 400, headers: noCache },
        );

    const url = new URL(request.url);
    const requested = revisionSchema
        .optional()
        .safeParse(url.searchParams.get('v') ?? undefined);
    if (!requested.success)
        return Response.json(
            { error: 'Invalid artwork revision.' },
            { status: 400, headers: noCache },
        );

    try {
        const kept = takeRedirected(id.data, requested.data);
        if (kept) return imageResponse(kept);
        const result = await exactReleaseArtwork(id.data);
        if (result.status !== 'found') redirected.delete(id.data);
        if (result.status === 'missing')
            return new Response(null, { status: 404, headers: noCache });
        if (result.status !== 'found')
            return Response.json(
                { error: 'Release artwork could not be loaded. Please retry.' },
                { status: 503, headers: noCache },
            );
        const revision = imageRevision(result.artwork.data);
        if (requested.data?.toLowerCase() === revision)
            return imageResponse(result.artwork);
        remember(id.data, revision, result.artwork);
        return redirectToRevision(url, revision);
    } catch (error) {
        console.error('Release artwork request failed:', error);
        return Response.json(
            { error: 'Release artwork could not be loaded. Please retry.' },
            { status: 503, headers: noCache },
        );
    }
}
